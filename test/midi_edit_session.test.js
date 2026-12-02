import assert from "node:assert/strict";
import test from "node:test";
import MidiEditSession, {
  AUTO_SAVE_DELAY_MS,
} from "../src/pages/games/MidiEditSession.js";
import { save_midi_channels } from "../src/pages/games/InventoryMidiEditApi.js";

const settle = () => new Promise((resolve) => setImmediate(resolve));

// A timer double: `run()` fires what is due, `pending` lists what is waiting.
function fake_timers() {
  let next = 1;
  const timers = new Map();
  return {
    set(callback, ms) {
      const id = next++;
      timers.set(id, { callback, ms });
      return id;
    },
    clear(id) {
      timers.delete(id);
    },
    get pending() {
      return [...timers.values()];
    },
    run() {
      const due = [...timers.values()];
      timers.clear();
      for (const { callback } of due) callback();
    },
  };
}

// A record whose working copy is a string "file" standing in for its bytes;
// every successful write changes the file, and on_changed reloads it.
function setup({ fail = () => null } = {}) {
  const timers = fake_timers();
  const record = { bytes: "v1" };
  const calls = [];
  const views = [];
  let reloads = 0;
  const write = (kind, payload, result) => {
    calls.push([kind, ...payload]);
    const error = fail(kind, calls.length);
    if (error) return Promise.reject(new Error(error));
    record.bytes = result;
    return Promise.resolve({});
  };
  const session = new MidiEditSession({
    asset_id: "bwv910",
    current_bytes: () => record.bytes,
    save_changes: (id, { programs }) =>
      write(
        "programs",
        [id, programs],
        `${record.bytes}+${JSON.stringify(programs)}`,
      ),
    replace_working_copy: (id, bytes, reason) =>
      write("replace", [id, bytes, reason], bytes),
    on_changed: async () => {
      reloads++;
      session.reloaded();
    },
    on_update: (view) => views.push(view),
    timers,
  });
  return { session, timers, record, calls, views, reloads: () => reloads };
}

test("an instrument choice is saved after the delay, replacing the loaded bytes", async () => {
  const { session, timers, calls, record, reloads } = setup();
  session.propose({ programs: { 0: 6 } });
  assert.deepEqual(
    timers.pending.map((timer) => timer.ms),
    [AUTO_SAVE_DELAY_MS],
  );
  assert.deepEqual(calls, []);
  timers.run();
  await settle();
  assert.deepEqual(calls, [["programs", "bwv910", { 0: 6 }]]);
  assert.equal(record.bytes, 'v1+{"0":6}');
  assert.equal(reloads(), 1);
  assert.deepEqual(session.view(), {
    can_undo: true,
    can_redo: false,
    busy: false,
    error: null,
  });
  assert.deepEqual(session.undo_stack, ["v1"]);
});

test("a newer choice restarts the delay; repeating the same one does not", async () => {
  const { session, timers, calls } = setup();
  session.propose({ programs: { 0: 6 } });
  const first = timers.pending[0];
  session.propose({ programs: { 0: 6 } });
  assert.equal(timers.pending[0], first);
  session.propose({ programs: { 0: 6, 1: 7 } });
  assert.equal(timers.pending.length, 1);
  assert.notEqual(timers.pending[0], first);
  timers.run();
  await settle();
  assert.deepEqual(calls, [["programs", "bwv910", { 0: 6, 1: 7 }]]);
});

test("nothing is saved without a change, with a channel conflict or before the file loads", () => {
  const { session, timers } = setup();
  session.propose({});
  session.propose({ programs: { 0: 6 } }, [2]);
  assert.equal(timers.pending.length, 0);
  // A conflict appearing cancels a save that was waiting.
  session.propose({ programs: { 0: 6 } });
  session.propose({ programs: { 0: 6 } }, [2]);
  assert.equal(timers.pending.length, 0);
  const unloaded = new MidiEditSession({
    asset_id: "x",
    current_bytes: () => null,
    save_changes: () => assert.fail("saved"),
    replace_working_copy: () => assert.fail("replaced"),
    timers,
  });
  unloaded.propose({ programs: { 0: 6 } });
  assert.equal(timers.pending.length, 0);
});

test("after a change, nothing is saved until the record has reloaded", async () => {
  const timers = fake_timers();
  let bytes = "v1";
  const calls = [];
  const session = new MidiEditSession({
    asset_id: "a",
    current_bytes: () => bytes,
    save_changes: async (id, { programs }) => {
      calls.push(programs);
      bytes = "v2";
    },
    replace_working_copy: async () => {},
    // The reload has not happened yet.
    on_changed: async () => {},
    timers,
  });
  session.propose({ programs: { 0: 6 } });
  timers.run();
  await settle();
  // The player still shows the old file's choices: they must not save twice.
  session.propose({ programs: { 0: 6 } });
  assert.equal(timers.pending.length, 0);
  session.reloaded();
  session.propose({ programs: { 1: 7 } });
  timers.run();
  await settle();
  assert.deepEqual(calls, [{ 0: 6 }, { 1: 7 }]);
});

test("undo and redo write back the exact earlier bytes; a new save clears redo", async () => {
  const { session, timers, calls, record } = setup();
  session.propose({ programs: { 0: 6 } });
  timers.run();
  await settle();
  session.propose({ programs: { 1: 7 } });
  timers.run();
  await settle();
  const v3 = record.bytes;
  assert.equal(v3, 'v1+{"0":6}+{"1":7}');
  await session.undo();
  assert.equal(record.bytes, 'v1+{"0":6}');
  await session.undo();
  assert.equal(record.bytes, "v1");
  assert.deepEqual(session.view(), {
    can_undo: false,
    can_redo: true,
    busy: false,
    error: null,
  });
  await session.redo();
  assert.equal(record.bytes, 'v1+{"0":6}');
  assert.deepEqual(calls.slice(2), [
    ["replace", "bwv910", 'v1+{"0":6}', "undo"],
    ["replace", "bwv910", "v1", "undo"],
    ["replace", "bwv910", 'v1+{"0":6}', "redo"],
  ]);
  assert.deepEqual(session.redo_stack, [v3]);
  session.propose({ programs: { 2: 40 } });
  timers.run();
  await settle();
  assert.deepEqual(session.redo_stack, []);
  assert.deepEqual(session.undo_stack, ["v1", 'v1+{"0":6}']);
  // Nothing to step: no request is made.
  const before = calls.length;
  await session.redo();
  assert.equal(calls.length, before);
});

test("undo and redo are unavailable while a write is running", async () => {
  const timers = fake_timers();
  let finish;
  const session = new MidiEditSession({
    asset_id: "a",
    current_bytes: () => "v1",
    save_changes: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
    replace_working_copy: () => assert.fail("stepped while busy"),
    timers,
  });
  session.undo_stack = ["v0"];
  session.propose({ programs: { 0: 6 } });
  timers.run();
  await settle();
  assert.deepEqual(session.view(), {
    can_undo: false,
    can_redo: false,
    busy: true,
    error: null,
  });
  await session.undo();
  session.propose({ programs: { 1: 7 } });
  assert.equal(timers.pending.length, 0);
  finish({});
  await settle();
  assert.equal(session.view().busy, false);
  assert.deepEqual(session.undo_stack, ["v0", "v1"]);
});

test("a conflict keeps the history, reports it and reloads the record", async () => {
  const { session, timers, calls, views, reloads } = setup({
    fail: (kind, count) => (count === 2 ? "file_conflict" : null),
  });
  session.propose({ programs: { 0: 6 } });
  timers.run();
  await settle();
  await session.undo();
  assert.deepEqual(session.undo_stack, ["v1"]);
  assert.deepEqual(session.redo_stack, []);
  assert.equal(views.at(-1).error, "midi_edit_conflict");
  assert.equal(reloads(), 2);
  assert.equal(calls.length, 2);
});

test("a failed save is not retried until the choice changes or the file reloads", async () => {
  let failures = 1;
  const { session, timers, calls, views } = setup({
    fail: (kind) =>
      kind === "programs" && failures-- > 0 ? "midi_edit_failed" : null,
  });
  session.propose({ programs: { 0: 6 } });
  timers.run();
  await settle();
  assert.equal(views.at(-1).error, "midi_edit_failed");
  assert.deepEqual(session.undo_stack, []);
  // The component proposes again after every update: no retry loop.
  session.propose({ programs: { 0: 6 } });
  assert.equal(timers.pending.length, 0);
  session.propose({ programs: { 0: 7 } });
  timers.run();
  await settle();
  assert.deepEqual(
    calls.map((call) => call[2]),
    [{ 0: 6 }, { 0: 7 }],
  );
  assert.equal(views.at(-1).error, null);
});

test("detaching saves a change still waiting, then stops updates", async () => {
  const { session, timers, calls, views } = setup();
  session.propose({ programs: { 0: 6 } });
  session.detach();
  assert.equal(timers.pending.length, 0);
  await settle();
  assert.deepEqual(calls, [["programs", "bwv910", { 0: 6 }]]);
  assert.deepEqual(views, []);
  session.propose({ programs: { 0: 7 } });
  assert.equal(timers.pending.length, 0);
});

test("detaching saves a held change; nothing waiting means nothing is saved", async () => {
  const held = setup();
  held.session.propose({ programs: { 0: 6 } }, [], { hold: true });
  held.session.detach();
  await settle();
  assert.deepEqual(held.calls, [["programs", "bwv910", { 0: 6 }]]);
  const idle = setup();
  idle.session.propose({});
  idle.session.detach();
  // A conflict also leaves nothing to save.
  const conflicted = setup();
  conflicted.session.propose({ programs: { 0: 6 } }, [0], { hold: true });
  conflicted.session.detach();
  await settle();
  assert.deepEqual([idle.calls, conflicted.calls], [[], []]);
});

test("auto-save sends instruments and mix through the catalog API with the current revision", async () => {
  const timers = fake_timers();
  const requests = [];
  const fetcher = async (url, options = {}) => {
    requests.push([url, options.method ?? "GET", options.body ?? null]);
    return {
      ok: true,
      json: async () => (options.method ? { saved: true } : { revision: 4 }),
    };
  };
  const session = new MidiEditSession({
    asset_id: "bwv 910",
    current_bytes: () => "v1",
    save_changes: (id, changes) =>
      save_midi_channels(id, changes, fetcher, "/"),
    replace_working_copy: async () => {},
    timers,
  });
  session.propose({ programs: { 0: 6 }, mix: { 1: { volume: 0.5 } } });
  timers.run();
  await settle();
  assert.deepEqual(requests, [
    ["/api/asset/environment-catalog/bwv%20910", "GET", null],
    [
      "/api/asset/environment-catalog/bwv%20910/midi/channels",
      "POST",
      JSON.stringify({
        revision: 4,
        programs: { 0: 6 },
        mix: { 1: { volume: 0.5 } },
      }),
    ],
  ]);
});

test("mixer changes save with instruments as one change; empty parts are left out", async () => {
  const timers = fake_timers();
  const saved = [];
  const session = new MidiEditSession({
    asset_id: "a",
    current_bytes: () => "v1",
    save_changes: async (id, changes) => {
      saved.push(changes);
    },
    replace_working_copy: async () => {},
    timers,
  });
  session.propose({ programs: {}, mix: {} });
  assert.equal(timers.pending.length, 0);
  session.propose({ programs: {}, mix: { 0: { volume: 0.5, pan: -0.25 } } });
  timers.run();
  await settle();
  assert.deepEqual(saved, [{ mix: { 0: { volume: 0.5, pan: -0.25 } } }]);
  assert.deepEqual(session.undo_stack, ["v1"]);
});

test("a held proposal waits, and saves once the hold is released", async () => {
  const timers = fake_timers();
  const saved = [];
  const session = new MidiEditSession({
    asset_id: "a",
    current_bytes: () => "v1",
    save_changes: async (id, changes) => {
      saved.push(changes);
    },
    replace_working_copy: async () => {},
    timers,
  });
  const mix = { mix: { 1: { volume: 0.7 } } };
  session.propose(mix);
  // Playback starts before the delay ends: the waiting save is cancelled.
  session.propose(mix, [], { hold: true });
  assert.equal(timers.pending.length, 0);
  session.propose({ mix: { 1: { volume: 0.6 } } }, [], { hold: true });
  assert.equal(timers.pending.length, 0);
  session.propose({ mix: { 1: { volume: 0.6 } } });
  timers.run();
  await settle();
  assert.deepEqual(saved, [{ mix: { 1: { volume: 0.6 } } }]);
});
