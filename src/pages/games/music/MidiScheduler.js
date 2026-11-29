import { schedule_midi_voice } from "./MidiVoice.js";

const LOOKAHEAD_SECONDS = 0.15;
const START_DELAY_SECONDS = 0.05;
const PUMP_INTERVAL_MS = 25;
const MAX_NOTES_PER_PUMP = 512;

// JS only feeds a short horizon; source starts/stops use the audio clock.
export default class MidiScheduler {
  constructor({
    context,
    destination,
    route_destination,
    song,
    samples,
    sample_session,
    on_buffering = () => {},
    on_complete,
    on_error,
    set_interval = (callback, delay) => setInterval(callback, delay),
    clear_interval = (timer) => clearInterval(timer),
  }) {
    Object.assign(this, {
      context,
      destination,
      route_destination,
      song,
      samples,
      sample_session,
      on_buffering,
      on_complete,
      on_error,
      set_interval,
      clear_interval,
    });
    this.voices = new Set();
    this.choke_groups = new Map();
    this.index = 0;
    this.timer = null;
    this.stopped = false;
    this.buffering = false;
    this.paused = false;
    this.stats = {
      scheduled: 0,
      skipped: 0,
      buffering_count: 0,
      max_lateness_seconds: 0,
    };
    this.origin = context.currentTime + START_DELAY_SECONDS;
  }

  get position_seconds() {
    return Math.min(
      this.song.duration_seconds,
      Math.max(0, this.context.currentTime - this.origin),
    );
  }

  start() {
    this.timer = this.set_interval(() => this.pump(), PUMP_INTERVAL_MS);
    this.pump();
  }

  pump() {
    if (this.stopped || this.buffering || this.paused) return;
    try {
      if (this.sample_session?.error) throw this.sample_session.error;
      this.sample_session?.prefetch(this.position_seconds, this.index);
      let count = 0;
      const horizon = this.context.currentTime + LOOKAHEAD_SECONDS;
      while (
        this.index < this.song.notes.length &&
        count++ < MAX_NOTES_PER_PUMP
      ) {
        const note = this.song.notes[this.index];
        if (this.origin + note.start_seconds > horizon) break;
        const sample = this.sample_session
          ? this.sample_session.acquire(this.index)
          : this.samples[this.index];
        if (!sample) {
          this.wait_for_samples();
          return;
        }
        this.index++;
        // Exclusive classes belong to a kit on a MIDI channel, including hits
        // split across tracks. Schedule the cut at the hit time, not pump time.
        const key =
          sample.playback_mode === "one-shot" && sample.choke_group
            ? `${note.channel}:${sample.instrument_id}:${sample.choke_group}`
            : null;
        const group = key ? (this.choke_groups.get(key) ?? new Set()) : null;
        if (group) {
          this.choke_groups.set(key, group);
          for (const previous of group)
            previous.choke(this.origin + note.start_seconds);
        }
        const voice = schedule_midi_voice(
          this.context,
          this.route_destination
            ? this.route_destination(note)
            : this.destination,
          note,
          sample,
          this.origin,
          (ended) => {
            sample.release_buffer?.();
            this.voices.delete(ended);
            group?.delete(ended);
            if (key && !group.size) this.choke_groups.delete(key);
          },
        );
        if (voice) {
          this.stats.scheduled++;
          this.stats.max_lateness_seconds = Math.max(
            this.stats.max_lateness_seconds,
            this.context.currentTime - this.origin - note.start_seconds,
          );
          this.voices.add(voice);
          group?.add(voice);
        } else {
          sample.release_buffer?.();
          this.stats.skipped++;
          if (key && !group.size) this.choke_groups.delete(key);
        }
      }
      if (
        this.index === this.song.notes.length &&
        !this.voices.size &&
        this.context.currentTime >= this.origin + this.song.duration_seconds
      ) {
        this.stop();
        this.on_complete();
      }
    } catch (error) {
      this.stop();
      this.on_error(error);
    }
  }

  wait_for_samples() {
    this.buffering = true;
    this.stats.buffering_count++;
    this.on_buffering(true);
    // Suspending freezes AudioContext time and active source offsets together;
    // no notes are skipped and held notes need not be reconstructed.
    void (async () => {
      await this.context.suspend();
      if (this.stopped) return;
      await this.sample_session.prepare(this.position_seconds, this.index);
      if (this.stopped) return;
      this.buffering = false;
      // A pause during buffering keeps the clock suspended until resume().
      if (!this.paused) {
        await this.context.resume();
        if (this.stopped) return;
      }
      this.on_buffering(false);
      this.pump();
    })().catch((error) => {
      if (this.stopped) return;
      this.stop();
      this.on_error(error);
    });
  }

  // Pause freezes the audio clock and sounding notes together (like
  // buffering); resume continues from the same instant.
  async pause() {
    if (this.stopped || this.paused) return;
    this.paused = true;
    if (!this.buffering) await this.context.suspend();
  }

  async resume() {
    if (this.stopped || !this.paused) return;
    this.paused = false;
    // Still buffering: its own resume continues once samples are ready.
    if (this.buffering) return;
    await this.context.resume();
    if (!this.stopped) this.pump();
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    if (this.timer !== null) this.clear_interval(this.timer);
    this.timer = null;
    for (const voice of [...this.voices]) {
      try {
        voice.stop();
      } catch {
        /* Continue stopping the other voices. */
      }
    }
    this.voices.clear();
    this.choke_groups.clear();
  }
}
