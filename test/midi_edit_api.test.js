import assert from "node:assert/strict";
import test from "node:test";
import {
  instrument_programs,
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
    ["/api/environment-catalog/bwv910", "GET", null],
    [
      "/api/environment-catalog/bwv910/midi/programs",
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
    `/api/environment-catalog/bwv910/midi/working?revision=${"c".repeat(64)}&reason=undo`,
  );
  assert.equal(calls[1][1], "POST");
  assert.equal(calls[1][2], bytes);
});
