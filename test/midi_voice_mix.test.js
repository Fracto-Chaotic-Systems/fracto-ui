import assert from "node:assert/strict";
import test from "node:test";
import { schedule_midi_voice } from "../src/pages/games/music/MidiVoice.js";
import { FakeContext, note } from "./midi_audio_fakes.js";

const sample = (extra = {}) => ({
  buffer: { duration: 4, sampleRate: 48000 },
  gain: 0.5,
  pan: 0,
  release_seconds: 0.1,
  playback_mode: "sustain",
  ...extra,
});
const levels = (context) =>
  context.gains[0].gain.events
    .filter(([kind]) => kind !== "cancel")
    .map(([, value]) => value);

test("a note's channel gain scales the sample level and its pan offsets the sample's", () => {
  const context = new FakeContext();
  schedule_midi_voice(
    context,
    {},
    { ...note(0, 1), channel_gain: 0.25, channel_pan: 0.5 },
    sample({ pan: -0.2 }),
    0,
    () => {},
  );
  // Attack from silence, sustain, release start, release end.
  assert.deepEqual(levels(context), [0, 0.125, 0.125, 0]);
  assert.deepEqual(context.pans[0].pan.events, [["set", 0.3, 0]]);
});

test("notes without channel mix data keep the sample's level and pan; pan stays in range", () => {
  const context = new FakeContext();
  schedule_midi_voice(
    context,
    {},
    note(0, 1),
    sample({ pan: 0.4 }),
    0,
    () => {},
  );
  assert.deepEqual(levels(context), [0, 0.5, 0.5, 0]);
  assert.deepEqual(context.pans[0].pan.events, [["set", 0.4, 0]]);
  const right = new FakeContext();
  schedule_midi_voice(
    right,
    {},
    { ...note(0, 1), channel_pan: 1 },
    sample({ pan: 0.4 }),
    0,
    () => {},
  );
  assert.deepEqual(right.pans[0].pan.events, [["set", 1, 0]]);
});

test("one-shot hits and chokes use the mixed level", () => {
  const context = new FakeContext();
  const voice = schedule_midi_voice(
    context,
    {},
    { ...note(0, 1), channel_gain: 0.5 },
    sample({ playback_mode: "one-shot", duration_seconds: 2 }),
    0,
    () => {},
  );
  voice.choke(0.5);
  assert.deepEqual(levels(context), [0.25, 0.25, 0]);
});
