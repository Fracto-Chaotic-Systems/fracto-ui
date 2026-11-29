/** Delay before a changed instrument choice is saved, so quick changes merge. */
export const AUTO_SAVE_DELAY_MS = 300;

const DEFAULT_TIMERS = {
  set: (callback, ms) => setTimeout(callback, ms),
  clear: (timer) => clearTimeout(timer),
};

/**
 * Edit session for a MIDI record's working copy (what plays and what is
 * published; the imported file never changes). The MIDI page creates one per
 * record.
 *
 * - `propose(programs, conflicts)`: the player's current instrument choices as
 *   per-channel programs. A non-empty proposal is saved automatically after
 *   `AUTO_SAVE_DELAY_MS`; a newer proposal restarts the delay. Nothing is
 *   saved while a channel has conflicting choices, while a save or step is
 *   running, or until the record has reloaded after a change (`reloaded()`).
 *   A proposal whose save failed is not retried until it changes or the record
 *   reloads.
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
    save_programs,
    replace_working_copy,
    on_changed = async () => {},
    on_update = () => {},
    timers = DEFAULT_TIMERS,
    delay = AUTO_SAVE_DELAY_MS,
  }) {
    Object.assign(this, {
      asset_id,
      current_bytes,
      save_programs,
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

  /** The component unmounted: cancel a pending save and stop notifying. */
  detach() {
    this.active = false;
    this.cancel();
  }

  /** The record's working copy was (re)loaded into the player. */
  reloaded() {
    this.awaiting = false;
    this.failed = null;
  }

  propose(programs, conflicts = []) {
    const signature = JSON.stringify(programs ?? {});
    if (
      !this.active ||
      signature === "{}" ||
      conflicts.length > 0 ||
      this.busy ||
      this.awaiting ||
      signature === this.failed ||
      !this.current_bytes()
    ) {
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

  async save(programs) {
    const before = this.current_bytes();
    if (!before || this.busy) return;
    await this.apply(
      () => this.save_programs(this.asset_id, programs),
      { undo: [...this.undo_stack, before], redo: [] },
      JSON.stringify(programs),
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
