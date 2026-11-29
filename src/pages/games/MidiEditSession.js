/** Delay before a changed instrument choice is saved, so quick changes merge. */
export const AUTO_SAVE_DELAY_MS = 300;

// `{ programs, mix }` without empty parts, in a stable order.
const non_empty = (changes) =>
  Object.fromEntries(
    ["programs", "mix"]
      .filter((key) => changes?.[key] && Object.keys(changes[key]).length)
      .map((key) => [key, changes[key]]),
  );

const DEFAULT_TIMERS = {
  set: (callback, ms) => setTimeout(callback, ms),
  clear: (timer) => clearTimeout(timer),
};

/**
 * Edit session for a MIDI record's working copy (what plays and what is
 * published; the imported file never changes). The MIDI page creates one per
 * record.
 *
 * - `propose(changes, conflicts, { hold })`: the player's current changes as
 *   `{ programs, mix }` (per-channel instruments and mixer volume/pan). A
 *   non-empty proposal is saved automatically after `AUTO_SAVE_DELAY_MS`; a
 *   newer proposal restarts the delay. Nothing is saved while a channel has
 *   conflicting settings, while `hold` is set (the MIDI page holds mixer
 *   changes during playback, since saving reloads the file), while a save or
 *   step is running, or until the record has reloaded after a change
 *   (`reloaded()`). A proposal whose save failed is not retried until it
 *   changes or the record reloads.
 *   A change still waiting when the component detaches is saved then.
 * - `undo()` / `redo()`: write back the exact earlier content. Each save or
 *   step pushes the bytes it replaced; a save clears the redo stack.
 * - A `file_conflict` (the record changed elsewhere) keeps the stacks, reports
 *   `midi_edit_conflict` and reloads the record; other failures report
 *   `midi_edit_failed`.
 *
 * `current_bytes()` returns the working copy's loaded content (a Blob).
 * `on_update` is called whenever `view()` may have changed.
 */
export default class MidiEditSession {
  constructor({
    asset_id,
    current_bytes,
    save_changes,
    replace_working_copy,
    on_changed = async () => {},
    on_update = () => {},
    timers = DEFAULT_TIMERS,
    delay = AUTO_SAVE_DELAY_MS,
  }) {
    Object.assign(this, {
      asset_id,
      current_bytes,
      save_changes,
      replace_working_copy,
      on_changed,
      on_update,
      timers,
      delay,
    });
    this.undo_stack = [];
    this.redo_stack = [];
    this.busy = false;
    this.error = null;
    // True after a change until the record has reloaded.
    this.awaiting = false;
    this.failed = null;
    this.timer = null;
    this.scheduled = null;
    // A proposal waiting for its hold to end (saved on detach if still held).
    this.held = null;
    this.active = true;
  }

  view() {
    return {
      can_undo: !this.busy && this.undo_stack.length > 0,
      can_redo: !this.busy && this.redo_stack.length > 0,
      busy: this.busy,
      error: this.error,
    };
  }

  /**
   * The component unmounted (another record, or the page closed): stop
   * notifying. A change still waiting (for its delay or a hold) is saved now
   * rather than lost.
   */
  detach() {
    const pending = this.scheduled ?? this.held;
    this.active = false;
    this.cancel();
    this.held = null;
    if (pending && !this.busy && !this.awaiting && this.current_bytes())
      void this.save(JSON.parse(pending));
  }

  /** The record's working copy was (re)loaded into the player. */
  reloaded() {
    this.awaiting = false;
    this.failed = null;
  }

  propose(changes, conflicts = [], { hold = false } = {}) {
    const signature = JSON.stringify(non_empty(changes));
    const blocked =
      !this.active ||
      signature === "{}" ||
      conflicts.length > 0 ||
      this.busy ||
      this.awaiting ||
      signature === this.failed ||
      !this.current_bytes();
    this.held = !blocked && hold ? signature : null;
    if (blocked || hold) {
      this.cancel();
      return;
    }
    if (this.timer !== null && this.scheduled === signature) return;
    this.cancel();
    this.scheduled = signature;
    this.timer = this.timers.set(() => {
      this.timer = null;
      this.scheduled = null;
      void this.save(JSON.parse(signature));
    }, this.delay);
  }

  cancel() {
    if (this.timer !== null) this.timers.clear(this.timer);
    this.timer = null;
    this.scheduled = null;
  }

  async save(changes) {
    const before = this.current_bytes();
    if (!before || this.busy) return;
    await this.apply(
      () => this.save_changes(this.asset_id, changes),
      { undo: [...this.undo_stack, before], redo: [] },
      JSON.stringify(changes),
    );
  }

  undo() {
    return this.step("undo", "redo", "undo");
  }

  redo() {
    return this.step("redo", "undo", "redo");
  }

  async step(from, to, reason) {
    const stacks = { undo: this.undo_stack, redo: this.redo_stack };
    const target = stacks[from].at(-1);
    const current = this.current_bytes();
    if (this.busy || !target || !current) return;
    await this.apply(
      () => this.replace_working_copy(this.asset_id, target, reason),
      { [from]: stacks[from].slice(0, -1), [to]: [...stacks[to], current] },
    );
  }

  async apply(operation, stacks, signature = null) {
    this.cancel();
    this.busy = true;
    this.error = null;
    this.notify();
    try {
      await operation();
    } catch (error) {
      const conflict = error?.message === "file_conflict";
      this.busy = false;
      this.error = conflict ? "midi_edit_conflict" : "midi_edit_failed";
      if (conflict) this.awaiting = true;
      else if (signature) this.failed = signature;
      this.notify();
      if (conflict) await this.on_changed();
      return;
    }
    this.undo_stack = stacks.undo;
    this.redo_stack = stacks.redo;
    this.busy = false;
    this.awaiting = true;
    this.notify();
    await this.on_changed();
  }

  notify() {
    if (this.active) this.on_update(this.view());
  }
}
