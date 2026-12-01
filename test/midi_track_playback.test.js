import test from "node:test";
import assert from "node:assert/strict";
import {
  active_track_notes,
  follow_track_scroll,
  event_at_time,
  build_track_event_lanes,
  arrange_track_rows,
  start_track_clock,
} from "../src/pages/games/music/MidiTrackPlayback.js";
import { index_track_notes } from "../src/pages/games/music/MidiTrackGeometry.js";

test("sustain follows each affected channel, including channels shared across tracks", () => {
  const rows = [
    { id: "track:0:channel:2", kind: "notes", channel: 2 },
    { id: "track:1:channel:0", kind: "notes", channel: 0 },
    { id: "track:2:channel:2", kind: "notes", channel: 2 },
  ];
  const lanes = [
    { id: "tempo", kind: "tempo" },
    { id: "meter", kind: "meter" },
    { id: "pedal:0", kind: "pedal", channel: 0 },
    { id: "pedal:2", kind: "pedal", channel: 2 },
  ];
  const arranged = arrange_track_rows(rows, lanes);
  assert.deepEqual(
    arranged.map((row) => [row.kind, row.channel]),
    [
      ["tempo", undefined],
      ["meter", undefined],
      ["notes", 2],
      ["pedal", 2],
      ["notes", 0],
      ["pedal", 0],
      ["notes", 2],
      ["pedal", 2],
    ],
  );
  assert.equal(new Set(arranged.map((row) => row.id)).size, arranged.length);
  assert.deepEqual(
    arrange_track_rows(rows, [{ id: "empty", kind: "pedal", channel: null }]),
    rows,
  );
});

test("highlight boundaries distinguish held keys, sustain, repeated pitches and silence", () => {
  const first = {
    id: "a",
    start_seconds: 0,
    key_release_seconds: 0.5,
    end_seconds: 1,
  };
  const second = {
    id: "b",
    start_seconds: 0.25,
    key_release_seconds: 0.75,
    end_seconds: 0.75,
  };
  const index = index_track_notes([first, second]);
  assert.deepEqual(active_track_notes(index, 0.5, true), {
    held: [second],
    sustained: [first],
  });
  assert.deepEqual(active_track_notes(index, 0.75, true), {
    held: [],
    sustained: [first],
  });
  assert.deepEqual(active_track_notes(index, 1, true), {
    held: [],
    sustained: [],
  });
  assert.deepEqual(active_track_notes(index, 0.5, false), {
    held: [],
    sustained: [],
  });
});

test("follow positioning uses viewport geometry and clamps to the song boundaries", () => {
  assert.equal(follow_track_scroll(5, 100, 0, 800, 2000), 0);
  assert.equal(follow_track_scroll(9, 100, 0, 800, 2000), 700);
  assert.equal(follow_track_scroll(20, 100, 0, 800, 2000), 1200);
  assert.equal(follow_track_scroll(0, 100, 700, 800, 2000), 0);
  assert.equal(follow_track_scroll(1, 100, 0, 800, 800), 0);
});

test("event lookup resolves simultaneous events deterministically and supports empty lanes", () => {
  const events = [
    { seconds: 0, value: 1 },
    { seconds: 1, value: 2 },
    { seconds: 1, value: 3 },
  ];
  assert.equal(event_at_time(events, 0.5), events[0]);
  assert.equal(event_at_time(events, 1), events[2]);
  assert.equal(event_at_time([], 0), null);
  assert.equal(event_at_time([{ seconds: 1 }], 0), null);
});

test("event lanes preserve default/changed tempo and meter, and independently close channel sustain", () => {
  const song = {
    duration_seconds: 3,
    tempos: [
      {
        id: "t0",
        seconds: 0,
        microseconds_per_quarter: 500000,
        inferred: true,
      },
      { id: "t1", seconds: 1, microseconds_per_quarter: 1000000 },
    ],
    time_signatures: [
      { id: "m0", seconds: 0, numerator: 4, denominator: 4, inferred: true },
    ],
    pedal_events: [
      { seconds: 0, channel: 0, down: true },
      { seconds: 0.2, channel: 1, down: true },
      { seconds: 0.3, channel: 0, down: true },
      { seconds: 1, channel: 0, down: false, controller: 121 },
      { seconds: 2, channel: 1, down: false },
      { seconds: 2.5, channel: 0, down: true },
    ],
  };
  const lanes = build_track_event_lanes(song);
  assert.deepEqual(
    lanes.map((l) => l.kind),
    ["tempo", "meter", "pedal", "pedal"],
  );
  assert.deepEqual(
    lanes[0].segments.map((s) => [s.start_seconds, s.end_seconds]),
    [
      [0, 1],
      [1, 3],
    ],
  );
  assert.equal(lanes[1].segments[0].inferred, true);
  assert.deepEqual(
    lanes[2].segments.map((s) => [s.start_seconds, s.end_seconds]),
    [
      [0, 1],
      [2.5, 3],
    ],
  );
  assert.deepEqual(
    lanes[3].segments.map((s) => [s.start_seconds, s.end_seconds]),
    [[0.2, 2]],
  );
});

test("files without pedal events have a stable empty lane", () => {
  const lanes = build_track_event_lanes({
    duration_seconds: 0,
    tempos: [{ seconds: 0 }],
    time_signatures: [{ seconds: 0 }],
    pedal_events: [],
  });
  assert.equal(lanes[2].channel, null);
  assert.equal(lanes[2].index, null);
  assert.deepEqual(lanes[2].events, []);
});

const frames = () => {
  let next = 0;
  const queued = new Map();
  return {
    queued,
    request_frame: (callback) => {
      queued.set(++next, callback);
      return next;
    },
    cancel_frame: (id) => queued.delete(id),
    tick: (timestamp) => {
      const [id, callback] = queued.entries().next().value;
      queued.delete(id);
      callback(timestamp);
    },
  };
};

test("one animation loop samples the audio clock without integrating frame time and cancels on cleanup", () => {
  const animation = frames(),
    published = [];
  let snapshot = {
    status: "playing",
    position_seconds: 10,
    clock_started: true,
    playback_id: 1,
  };
  const stop = start_track_clock(
    () => snapshot,
    (frame) => published.push(frame),
    animation,
  );
  assert.equal(animation.queued.size, 1);
  animation.tick(0);
  snapshot = { ...snapshot, position_seconds: 10.37 };
  animation.tick(40);
  assert.deepEqual(
    published.map((p) => p.position_seconds),
    [10, 10.37],
  );
  snapshot = { ...snapshot, position_seconds: 10.37 };
  animation.tick(80);
  assert.equal(published.at(-1).position_seconds, 10.37);
  stop();
  assert.equal(animation.queued.size, 0);
});

test("completion/disposal stops requesting frames and cancelled callbacks cannot publish", () => {
  const animation = frames();
  let published = 0;
  let snapshot = { status: "playing" };
  const stop = start_track_clock(
    () => snapshot,
    () => published++,
    animation,
  );
  const callback = [...animation.queued.values()][0];
  stop();
  callback(0);
  assert.equal(published, 0);
  assert.equal(animation.queued.size, 0);
  start_track_clock(
    () => snapshot,
    () => published++,
    animation,
  );
  snapshot = { status: "completed" };
  animation.tick(0);
  assert.equal(animation.queued.size, 0);
  start_track_clock(
    () => null,
    () => published++,
    animation,
  );
  animation.tick(0);
  assert.equal(animation.queued.size, 0);
});

test("the playhead holds its place while paused or buffering", async () => {
  const { track_clock_position } =
    await import("../src/pages/games/music/useMidiTrackClock.js");
  const frame = { playback_id: 4, position_seconds: 12.5, clock_started: true };
  assert.deepEqual(track_clock_position("playing", frame, 4, 60), {
    position: 12.5,
    running: true,
  });
  assert.deepEqual(track_clock_position("paused", frame, 4, 60), {
    position: 12.5,
    running: false,
  });
  assert.deepEqual(track_clock_position("buffering", frame, 4, 60), {
    position: 12.5,
    running: false,
  });
  assert.deepEqual(track_clock_position("stopped", frame, 4, 60), {
    position: 0,
    running: false,
  });
  assert.deepEqual(track_clock_position("completed", frame, 4, 60), {
    position: 60,
    running: false,
  });
  assert.equal(
    track_clock_position("paused", frame, 5, 60).position,
    0,
    "stale playback",
  );
});

test("held playheads render their frozen position before effects and reject stale playback", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { default: useMidiTrackClock } =
    await import("../src/pages/games/music/useMidiTrackClock.js");
  const read = () => ({
    playback_id: 4,
    position_seconds: 12.5,
    clock_started: true,
  });
  function Position({ status, playback_id }) {
    const clock = useMidiTrackClock(status, playback_id, read, 60);
    return createElement("span", null, `${clock.position}:${clock.running}`);
  }
  for (const status of ["paused", "buffering"]) {
    assert.equal(
      renderToStaticMarkup(createElement(Position, { status, playback_id: 4 })),
      "<span>12.5:false</span>",
    );
    assert.equal(
      renderToStaticMarkup(createElement(Position, { status, playback_id: 5 })),
      "<span>0:false</span>",
    );
  }
});
