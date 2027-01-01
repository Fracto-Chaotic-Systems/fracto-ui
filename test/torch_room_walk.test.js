import assert from "node:assert/strict";
import test from "node:test";
import { torch_room_floor } from "@fracto/sdk/game/TorchRoomShell.js";
import { WORLD_LAYOUTS } from "@fracto/sdk/game/WorldLayouts.js";
import { create_controller_input } from "../src/pages/games/controllers/ControllerInput.js";
import { long_arrival } from "../src/pages/games/pedestal/Arrival.js";
import {
  WALK,
  create_room_walk,
  eyes_of,
  footing,
} from "../src/pages/games/torchroom/RoomWalk.js";
import { read_pad } from "../src/pages/games/torchroom/RoomWalkInput.js";

const FRAME = 1 / 60;
const layout_of = (world) => WORLD_LAYOUTS.find((one) => one.world === world);
const pedestals_of = ({ plan, rings }) =>
  rings.flatMap(({ radius, emblems }) =>
    emblems.map(({ angle }) => {
      const way = (angle * Math.PI) / 180,
        far = radius * plan.metres_per_unit;
      return { x: far * Math.cos(way), z: -far * Math.sin(way) };
    }),
  );
const walk_in = (layout) =>
  create_room_walk(layout, { eyes: 1.15, pedestals: pedestals_of(layout) });

test("the player's eyes are as high as a docent's", () => {
  const eyes = eyes_of([1.22, 1.37]);
  assert.ok(eyes > 1.14 && eyes < 1.16, `${eyes}`);
});

test("the player drops onto the disk as a docent does, facing the door", () => {
  const arrival = long_arrival(10),
    walk = create_room_walk(layout_of(5), { eyes: 1.15, arrival, height: 10 }),
    high = [];
  assert.ok(walk.now().at[1] > 11);
  for (let t = 0; t < arrival.touch - FRAME; t += FRAME) {
    walk.step({ forward: 1, turn: 1 }, FRAME); // nothing to walk on yet
    const { at, yaw } = walk.now();
    high.push(at[1]);
    assert.deepEqual([at[0], at[2], yaw], [0, 0, -Math.PI / 2]);
  }
  high.slice(1).forEach((y, i) => assert.ok(y <= high[i]));
  assert.ok(high.at(-1) < 1.7);
  for (let i = 0; i < 90; i++) walk.step({}, FRAME);
  const now = walk.now();
  assert.ok(now.landed && Math.abs(now.at[1] - 1.156) < 1e-3);
  assert.equal(now.pitch, 0);
  walk.step({ forward: 1 }, 0.5);
  assert.ok(walk.now().at[0] > 0.1, "ahead is towards the door");
});

test("whatever the player does, in every room, there is carpet underfoot", () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const layout of WORLD_LAYOUTS) {
    const walk = walk_in(layout),
      pedestals = pedestals_of(layout);
    let input = {},
      level = 0;
    for (let i = 0; i < 9000; i++) {
      if (i % 50 === 0)
        input = {
          forward: random() * 1.6 - 0.4,
          turn: random() * 2 - 1,
          aside: random() * 0.6 - 0.3,
        };
      walk.step(input, FRAME);
      const [x, , z] = walk.now().at,
        floor = torch_room_floor(layout, x, z);
      assert.notEqual(floor.surface, "stone");
      assert.ok(Math.abs(floor.level - level) <= 1, "one riser at a time");
      level = floor.level;
      for (const one of pedestals)
        assert.ok(Math.hypot(x - one.x, z - one.z) > WALK.pedestal - 1e-6);
    }
  }
});

test("the way to the door is open, and ends before the wall", () => {
  for (const layout of WORLD_LAYOUTS) {
    const walk = walk_in(layout);
    for (let i = 0; i < 1200; i++) walk.step({ forward: 1 }, FRAME);
    const wall = layout.plan.wall * layout.plan.metres_per_unit;
    assert.ok(Math.abs(walk.now().at[0] - (wall - WALK.door)) < 0.05);
  }
});

test("the west aisle leads up, but nobody gets past a docent that stands on it", () => {
  for (const layout of WORLD_LAYOUTS.filter(({ rings }) => rings.length > 1)) {
    const walk = walk_in(layout),
      closed = pedestals_of(layout).filter(({ x, z }) => footing(layout, x, z));
    walk.step({ yaw: Math.PI }, FRAME);
    for (let i = 0; i < 2400; i++) walk.step({ forward: 1 }, FRAME);
    const [x, y, z] = walk.now().at,
      { level } = torch_room_floor(layout, x, z),
      name = `torch room ${layout.world}`;
    assert.equal(closed.length, { 1: 1, 3: 2, 5: 0, 7: 1 }[layout.world], name);
    assert.equal(level, closed.length ? 0 : layout.rings.length - 1, name);
    assert.ok(Math.abs(y - layout.rings[level].elevation_m - 1.156) < 0.01);
    if (closed.length)
      assert.ok(x > Math.max(...closed.map((one) => one.x)) + 0.2, name);
  }
});

test("beside the way to the door one climbs to every tier, and comes down again", () => {
  for (const layout of WORLD_LAYOUTS)
    for (const { walkway, elevation_m } of layout.rings.slice(1))
      for (const side of [1, -1]) {
        const walk = walk_in(layout),
          radius = walkway.radius * layout.plan.metres_per_unit;
        while (walk.now().at[0] < radius) walk.step({ forward: 1 }, FRAME);
        for (let i = 0; i < 40; i++) walk.step({}, FRAME);
        for (let i = 0; i < 130; i++) walk.step({ aside: side }, FRAME);
        const up = walk.now().at;
        assert.ok(Math.abs(up[1] - elevation_m - 1.156) < 0.01, `${up}`);
        assert.ok(Math.abs(up[2]) > 1.2);
        for (let i = 0; i < 150; i++) walk.step({ aside: -side }, FRAME);
        assert.ok(Math.abs(walk.now().at[1] - 1.156) < 0.11);
      }
});

test("all of the carpet can be reached", () => {
  const grid = 0.05;
  for (const layout of WORLD_LAYOUTS) {
    const wall = layout.plan.wall * layout.plan.metres_per_unit,
      pedestals = pedestals_of(layout),
      many = Math.ceil(wall / grid),
      open = new Map();
    for (let i = -many; i <= many; i++)
      for (let k = -many; k <= many; k++) {
        const [x, z] = [i * grid, k * grid],
          floor = footing(layout, x, z);
        if (
          floor &&
          pedestals.every((p) => Math.hypot(x - p.x, z - p.z) >= WALK.pedestal)
        )
          open.set(`${i} ${k}`, { i, k, level: floor.level });
      }
    const seen = new Set(["0 0"]),
      next = [open.get("0 0")];
    while (next.length) {
      const { i, k, level } = next.pop();
      for (const [di, dk] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const key = `${i + di} ${k + dk}`,
          to = open.get(key);
        if (!to || seen.has(key) || Math.abs(to.level - level) > 1) continue;
        seen.add(key);
        next.push(to);
      }
    }
    assert.ok(
      seen.size > open.size * 0.995,
      `torch room ${layout.world}: ${seen.size} of ${open.size}`,
    );
  }
});

test("the left stick walks and turns, the right one looks, the arrow pad walks", () => {
  const pad = create_controller_input(),
    held = (index) =>
      Array.from({ length: 18 }, (_, i) => ({
        value: i === index ? 0.1 : 0,
        pressed: i === index,
      }));
  pad.update({ connected: true, axis_scale: 0.25, axes: [0, -1, 0, 0] });
  assert.deepEqual(read_pad(pad.get_snapshot()), {
    forward: 1,
    turn: 0,
    look_up: 0,
    actions: ["move"],
  });
  pad.update({ connected: true, axes: [1, 0, 0, 0] });
  assert.equal(read_pad(pad.get_snapshot()).turn, 1);
  pad.update({ connected: true, axes: [0, 0, 0, -1] });
  assert.equal(read_pad(pad.get_snapshot()).look_up, 1);
  assert.deepEqual(read_pad(pad.get_snapshot()).actions, ["look"]);
  pad.update({ connected: true, axes: [], buttons: held(13) });
  assert.equal(read_pad(pad.get_snapshot()).forward, -1);
  pad.update({ connected: true, axes: [], buttons: held(15) });
  assert.equal(read_pad(pad.get_snapshot()).turn, 1);
  pad.reset();
  assert.equal(read_pad(pad.get_snapshot()).forward, 0);
});
