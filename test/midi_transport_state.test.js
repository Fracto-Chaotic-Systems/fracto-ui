import assert from "node:assert/strict";
import test from "node:test";
import {
  transport_clock,
  transport_controls,
} from "../src/pages/games/MidiTransportState.js";

const ready = { status: "ready", catalog: { catalog: {} } };
const player = (status, extra = {}) => ({
  loaded: true,
  reading: false,
  catalog: ready.catalog,
  ...extra,
  snapshot: {
    status,
    position_seconds: 75.9,
    duration_seconds: 601.2,
    ...extra.snapshot,
  },
});
const enabled = (controls) => ({
  play: !controls.play.disabled,
  pause: !controls.pause.disabled,
  restart: !controls.restart.disabled,
});

test("play and restart are available when ready; pause only while sounding", () => {
  assert.deepEqual(enabled(transport_controls(player("ready"))), {
    play: true,
    pause: false,
    restart: true,
  });
  for (const status of ["playing", "buffering"])
    assert.deepEqual(enabled(transport_controls(player(status))), {
      play: false,
      pause: true,
      restart: true,
    });
  for (const status of ["stopped", "completed"])
    assert.deepEqual(enabled(transport_controls(player(status))), {
      play: true,
      pause: false,
      restart: true,
    });
});

test("while paused, Play reads Resume and Pause is unavailable", () => {
  const controls = transport_controls(player("paused"));
  assert.equal(controls.play.label, "midi_resume");
  assert.deepEqual(enabled(controls), {
    play: true,
    pause: false,
    restart: true,
  });
  assert.equal(transport_controls(player("ready")).play.label, "midi_play");
});

test("nothing plays before the file and the instrument catalog are ready", () => {
  const off = { play: false, pause: false, restart: false };
  assert.deepEqual(
    enabled(transport_controls(player("idle", { loaded: false }))),
    off,
  );
  assert.deepEqual(
    enabled(transport_controls(player("idle", { reading: true }))),
    off,
  );
  assert.deepEqual(enabled(transport_controls(player("loading"))), {
    play: false,
    pause: false,
    restart: false,
  });
  assert.deepEqual(
    enabled(
      transport_controls(player("ready", { catalog: { status: "loading" } })),
    ),
    off,
  );
  // A refresh with a catalog already in hand does not block playback.
  assert.equal(
    transport_controls(
      player("ready", { catalog: { status: "loading", catalog: {} } }),
    ).play.disabled,
    false,
  );
});

test("the time reads position / length in whole seconds once loaded", () => {
  assert.equal(transport_controls(player("playing")).time, "1:15 / 10:01");
  assert.equal(
    transport_controls(player("idle", { loaded: false })).time,
    null,
  );
  assert.equal(transport_clock(0), "0:00");
  assert.equal(transport_clock(59.99), "0:59");
  assert.equal(transport_clock(undefined), "0:00");
});
