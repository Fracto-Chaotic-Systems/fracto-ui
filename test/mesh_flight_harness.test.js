import test from "node:test";
import assert from "node:assert/strict";
import { INITIAL_FLIGHT_STATE } from "../src/pages/games/flight/FlightState.js";
import { mesh_flight_camera } from "../src/pages/games/meshflight/MeshFlightCamera.js";
import { mesh_flight_grid } from "../src/pages/games/meshflight/MeshFlightGrid.js";
import { create_frame_meter } from "../src/pages/games/meshflight/MeshFlightMeter.js";

const level = { ...INITIAL_FLIGHT_STATE, camera_pitch_deg: 0 };
const close = (actual, expected) =>
  actual.forEach((value, index) =>
    assert.ok(Math.abs(value - expected[index]) < 1e-12, `${actual}`),
  );
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

test("a level north-facing craft looks down render -z with east on the right", () => {
  const view = mesh_flight_camera(level);
  close(view.forward, [0, 0, -1]);
  close(view.right, [1, 0, 0]);
  close(view.up, [0, 1, 0]);
  assert.equal(view.vertical_fov_deg, 60);
});

test("the camera basis stays a right-handed rotation through heading, pitch, bank and look", () => {
  const view = mesh_flight_camera({
    ...level,
    heading_deg: 75,
    pitch_deg: -20,
    roll_deg: 35,
    camera_heading_deg: 110,
    camera_pitch_deg: -40,
  });
  // three.js cameras look along -z: right x up = back = -forward.
  close(
    cross(view.right, view.up),
    view.forward.map((value) => -value),
  );
  assert.ok(Math.abs(Math.hypot(...view.forward) - 1) < 1e-12);
});

test("heading east turns the view toward render +x and looking down lowers it", () => {
  close(mesh_flight_camera({ ...level, heading_deg: 90 }).forward, [1, 0, 0]);
  assert.ok(
    mesh_flight_camera({ ...level, camera_pitch_deg: -30 }).forward[1] < 0,
  );
});

test("grid cells follow tile boundaries and the level deepens as altitude halves", () => {
  const at = (altitude_world, position_re = 0, position_im = 0) =>
    mesh_flight_grid({ altitude_world, position_re, position_im });
  // Altitude 1: level-2 tiles are one unit wide.
  assert.deepEqual(at(1), {
    level: 2,
    blend: 0,
    scale: 1,
    offset_x: 0,
    offset_z: 0,
  });
  assert.equal(at(0.5).level, 3);
  assert.equal(at(2 ** -20).level, 22);
  const between = at(0.75);
  assert.equal(between.level, 2);
  assert.ok(between.blend > 0 && between.blend < 1);
  assert.equal(between.scale, 0.75);
  // A quarter of a level-3 tile (width 0.5) east and north of a boundary.
  const moved = at(0.5, -0.5 + 0.125, 0.125);
  assert.equal(moved.offset_x, 0.25);
  assert.equal(moved.offset_z, 0.75);
  assert.throws(() => at(0), RangeError);
});

test("grid offsets keep sub-cell precision at deep zoom", () => {
  const cell = 2 ** -30;
  const grid = mesh_flight_grid({
    altitude_world: cell,
    position_re: -0.75 + cell * 0.375,
    position_im: 0.1,
  });
  assert.equal(grid.level, 32);
  assert.ok(Math.abs(grid.offset_x - 0.375) < 1e-6);
});

test("the frame meter reports rate, mean, worst frame and cpu time per interval", () => {
  const meter = create_frame_meter({ report_ms: 100 });
  assert.equal(meter.frame(0, 1), null);
  assert.equal(meter.frame(20, 2), null);
  assert.equal(meter.frame(40, 2), null);
  assert.equal(meter.frame(90, 2), null);
  const report = meter.frame(100, 2);
  assert.equal(report.frames_per_second, 40);
  assert.equal(report.frame_ms, 25);
  assert.equal(report.worst_frame_ms, 50);
  assert.equal(report.cpu_ms, 2);
  assert.equal(meter.frame(110, 1), null);
  meter.reset();
  assert.equal(meter.frame(500, 1), null);
});
