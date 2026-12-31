import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { WORLD_LAYOUTS } from "@fracto/sdk/game/WorldLayouts.js";
import {
  ARRIVAL_SECONDS,
  TOUCH_SECONDS,
  arrival_at,
  long_arrival,
} from "../src/pages/games/pedestal/Arrival.js";
import { all_effects } from "../src/pages/games/population/PopulationEffects.js";
import {
  FALL,
  layout_of,
  room_light,
  room_places,
  room_view,
} from "../src/pages/games/torchroom/RoomStage.js";

test("only torch rooms have a layout to stand in", () => {
  assert.equal(layout_of("torch-room-09").world, 9);
  for (const id of ["torch-room-04", "torch-room-pedestal", "grasses-2"])
    assert.equal(layout_of(id), null);
});

test("everybody has the place of their own pedestal, ring by ring, facing the centre", () => {
  const layout = WORLD_LAYOUTS.find(({ world }) => world === 5),
    metre = layout.plan.metres_per_unit,
    model = new THREE.Group(),
    codes = [];
  for (const ring of [...layout.rings].reverse())
    for (const { code, angle } of ring.emblems) {
      const pedestal = new THREE.Group(),
        plate = new THREE.Mesh(),
        way = (angle * Math.PI) / 180,
        far = ring.radius * metre;
      plate.userData.nameplate = code;
      pedestal.position.set(
        far * Math.cos(way),
        ring.elevation_m,
        -far * Math.sin(way),
      );
      model.add(pedestal.add(plate));
      codes.push(code);
    }
  const places = room_places(model, layout);
  assert.deepEqual(places.map(({ code }) => code).sort(), codes.sort());
  places.forEach(({ x, y, z, turn, row }, i) => {
    assert.ok(!i || row >= places[i - 1].row);
    assert.equal(y, layout.rings[row].elevation_m);
    const far = Math.hypot(x, z);
    assert.ok(Math.abs(x + far * Math.sin(turn)) < 1e-9);
    assert.ok(Math.abs(z + far * Math.cos(turn)) < 1e-9);
  });
});

test("a room is seen whole, from the side across from the door, whatever the picture's shape", () => {
  for (const [radius, aspect] of [
    [3.1, 0.7],
    [3.1, 3],
    [7.6, 1.4],
  ]) {
    const { from, to } = room_view(radius, 30, aspect),
      camera = new THREE.PerspectiveCamera(30, aspect, 0.05, 200);
    assert.ok(from[0] < -radius && from[1] > 1 && from[2] === 0);
    camera.position.set(...from);
    camera.lookAt(...to);
    camera.updateMatrixWorld();
    for (const point of [
      [-radius, 0, 0],
      [0, 0, radius],
      [0, 0, -radius],
      [radius, 0, 0],
      [radius, 3.3, 0], // over the torches
    ]) {
      const { x, y, z } = new THREE.Vector3(...point).project(camera);
      assert.ok(Math.abs(x) < 1 && Math.abs(y) < 1 && z < 1, `${point}`);
    }
  }
});

test("the light besides the fires goes from none to that of any preview", () => {
  const dark = all_effects(room_light(0)),
    light = all_effects(room_light(1));
  for (const name of ["strength", "ambient", "front", "back"]) {
    assert.equal(dark[name], 0);
    assert.ok(light[name] > 0);
  }
  assert.equal(light.backdrop, 0);
});

test("from the dark one falls freely, and lands as in every drop", () => {
  const arrival = long_arrival(FALL),
    heights = [];
  assert.ok(FALL >= 10);
  const { drop, above, light } = arrival.at(arrival.touch);
  assert.ok(Math.abs(drop - arrival_at(TOUCH_SECONDS).drop) < 1e-9);
  assert.ok(above < 1e-6 && Math.abs(light - 1) < 1e-6);
  // Of the clip itself: 1.93 m, freely.
  const clip = 19 / 30,
    height = (seconds) => {
      const now = arrival.at(seconds);
      return now.above + 1.93 * (1 - Math.min(1, now.drop / clip) ** 2);
    };
  const start = 0.3;
  assert.equal(arrival.at(start - 0.01).drop, null);
  assert.ok(Math.abs(height(start) - FALL) < 1e-6);
  for (let t = start; t < arrival.touch; t += 1 / 60) heights.push(height(t));
  const speeds = heights.slice(1).map((h, i) => heights[i] - h);
  speeds.slice(1).forEach((speed, i) =>
    // always as much faster as the frame before
    assert.ok(Math.abs(speed - speeds[i] - 9.62 / 3600) < 1e-3),
  );
  assert.ok(arrival.seconds > ARRIVAL_SECONDS);
  assert.equal(arrival.at(arrival.seconds).light, 0);
  // Without more height it is the drop as it was.
  const same = long_arrival(0);
  for (const t of [0.1, 0.5, 0.9, 1.5])
    assert.deepEqual(
      [same.at(t).drop, same.at(t).above],
      [arrival_at(t).drop, 0],
    );
});
