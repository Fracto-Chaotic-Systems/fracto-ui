import assert from "node:assert/strict";
import test from "node:test";
import {
  instrument_programs,
  mix_changes,
  save_midi_channels,
  save_midi_programs,
  replace_midi_working_copy,
} from "../src/pages/games/InventoryMidiEditApi.js";

const registry = {
  providers: {
    harpsichord: { programs: [6] },
    grandb: { programs: [0] },
    clavinet: { programs: [7] },
  },
};
const song = {
  notes: [
    { channel: 0, program: 7 },
    { channel: 1, program: 7 },
    { channel: 2, program: 0 },
    { channel: 9, program: 0 },
  ],
};

test("player choices become per-channel programs, only where they change the file", () => {
  assert.deepEqual(
    instrument_programs(
      song,
      {
        "track:1:channel:0": "harpsichord",
        "track:1:channel:1": "clavinet",
        "track:1:channel:2": "original",
        "track:2:channel:9": "harpsichord",
      },
      registry,
    ),
    { programs: { 0: 6 }, conflicts: [] },
  );
  assert.deepEqual(
    instrument_programs(
      song,
      { "track:1:channel:0": "harpsichord", "track:2:channel:0": "grandb" },
      registry,
    ),
    { programs: {}, conflicts: [0] },
  );
});

test("saving reads the current revision, then posts the programs", async () => {
  const calls = [];
  const fetcher = async (url, options = {}) => {
    calls.push([url, options.method ?? "GET", options.body ?? null]);
    return url.endsWith("/midi/programs")
      ? Response.json({ revision: "b".repeat(64) })
      : Response.json({ revision: "a".repeat(64), record: {} });
  };
  await save_midi_programs("bwv910", { 0: 6 }, fetcher, "/");
  assert.deepEqual(calls, [
    ["/api/asset/environment-catalog/bwv910", "GET", null],
    [
      "/api/asset/environment-catalog/bwv910/midi/programs",
      "POST",
      JSON.stringify({ revision: "a".repeat(64), programs: { 0: 6 } }),
    ],
  ]);
  await assert.rejects(
    save_midi_programs(
      "x",
      {},
      async () => Response.json({ error: "file_conflict" }, { status: 409 }),
      "/",
    ),
    /file_conflict/,
  );
});

test("undo and redo send the exact earlier bytes with the current revision", async () => {
  const calls = [];
  const bytes = new Blob([new Uint8Array([77, 84])]);
  const fetcher = async (url, options = {}) => {
    calls.push([url, options.method ?? "GET", options.body ?? null]);
    return Response.json({ revision: "c".repeat(64) });
  };
  await replace_midi_working_copy("bwv910", bytes, "undo", fetcher, "/");
  assert.equal(
    calls[1][0],
    `/api/asset/environment-catalog/bwv910/midi/working?revision=${"c".repeat(64)}&reason=undo`,
  );
  assert.equal(calls[1][1], "POST");
  assert.equal(calls[1][2], bytes);
});

test("mixer settings become per-channel volume and pan; mute and solo are not saved", () => {
  const neutral = { mute: false, solo: false, volume: 1, pan: 0 };
  assert.deepEqual(
    mix_changes({
      "track:1:channel:0": { ...neutral, volume: 0.5 },
      "track:2:channel:1": { ...neutral, pan: -0.3, mute: true },
      "track:3:channel:2": { ...neutral, solo: true },
      "track:4:channel:9": { ...neutral, volume: 0.8, pan: 0.2 },
    }),
    {
      mix: {
        0: { volume: 0.5 },
        1: { pan: -0.3 },
        9: { volume: 0.8, pan: 0.2 },
      },
      conflicts: [],
    },
  );
  // Tracks sharing a channel must agree, unless none of them changes it.
  assert.deepEqual(
    mix_changes({
      "track:1:channel:3": { ...neutral, volume: 0.5 },
      "track:2:channel:3": neutral,
      "track:3:channel:4": { ...neutral, mute: true },
      "track:4:channel:4": neutral,
      "track:5:channel:5": { ...neutral, pan: 0.5 },
      "track:6:channel:5": { ...neutral, pan: 0.5 },
    }),
    { mix: { 5: { pan: 0.5 } }, conflicts: [3] },
  );
  assert.deepEqual(mix_changes(undefined), { mix: {}, conflicts: [] });
});

test("instrument and mixer changes are posted together, without empty parts", async () => {
  const requests = [];
  const fetcher = async (url, options = {}) => {
    requests.push([url, options.method ?? "GET", options.body ?? null]);
    return { ok: true, json: async () => ({ revision: "r1" }) };
  };
  await save_midi_channels(
    "song",
    { programs: {}, mix: { 0: { pan: 0.5 } } },
    fetcher,
    "/",
  );
  assert.deepEqual(requests[1], [
    "/api/asset/environment-catalog/song/midi/channels",
    "POST",
    JSON.stringify({ revision: "r1", mix: { 0: { pan: 0.5 } } }),
  ]);
});
