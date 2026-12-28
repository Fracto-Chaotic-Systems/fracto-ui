import assert from "node:assert/strict";
import test from "node:test";
import { WORLD_LAYOUTS } from "@fracto/sdk/game/WorldLayouts.js";
import { moment_of } from "../src/pages/games/population/KitMovement.js";
import { stage_of } from "../src/pages/games/population/PopulationScene.js";
import {
  SPACING,
  team_lines,
  team_places,
} from "../src/pages/games/population/TeamStage.js";

const near = (a, b) => assert.ok(Math.abs(a - b) < 0.005, `${a} is not ${b}`);
const team = (world, number, count) =>
  Array.from({ length: count }, (_, i) => ({
    id: `W${number}-${i}`,
    world,
    place: { number },
  }));

test("a torch's worlds stand as far apart, and as high, as the rings of its room", () => {
  for (const layout of WORLD_LAYOUTS.filter(({ rings }) => rings.length > 1)) {
    const { rings, plan } = layout,
      lines = team_lines(
        rings.flatMap(({ number, emblems }) =>
          team(layout.world, number, emblems.length),
        ),
      );
    assert.equal(lines.length, rings.length);
    lines.forEach((line, i) => {
      const ring = rings[i],
        out = (radius) => (rings[0].radius - radius) * plan.metres_per_unit;
      assert.equal(line.people.length, ring.emblems.length);
      near(line.z, out(ring.radius));
      near(line.y, ring.elevation_m - rings[0].elevation_m);
      if (!i) return assert.equal(line.edge, null);
      near(line.edge, out(ring.riser));
      near(line.carpet.z, out(ring.walkway.radius));
      near(line.carpet.width, ring.walkway.width * plan.metres_per_unit);
      // the carpet runs to the edge of its tier
      return near(line.carpet.z + line.carpet.width / 2, line.edge);
    });
  }
});

test("one world's large team is folded into lines as far apart as rings, on one level", () => {
  for (const [count, rows] of [
    [1, 1],
    [3, 1],
    [11, 2],
    [16, 3],
  ]) {
    const people = team(9, 9, count),
      lines = team_lines(people);
    assert.equal(lines.length, rows);
    assert.deepEqual(
      team_places(lines).map(({ person }) => person),
      people,
    );
    lines.forEach((line, i) => {
      near(line.z, -1.95 * i);
      assert.deepEqual([line.y, line.edge], [0, null]);
      near(line.carpet.z - line.z, 0.975); // as far as the hop goes (controls.py)
    });
  }
  const [a, b] = team_places(team_lines(team(3, 3, 3)));
  near(a.x - b.x, SPACING); // from the right: the youngest, at the largest emblem
});

test("a movement that ends elsewhere rests there before it begins again", () => {
  const walk = { frames: 30, fps: 30 },
    hop = { ...walk, travels: true };
  assert.equal(moment_of(walk, 1.25), 0.25);
  assert.equal(moment_of(hop, 0.1), 0, "still on the pedestal");
  assert.ok(moment_of(hop, 1.7) > 1, "past its end: held at the last frame");
  near(moment_of(hop, 2.8), 0);
});

test("a cycle goes on without a stop: its last frame is its first", () => {
  const walk = { frames: 31, fps: 30, cycle: true };
  near(moment_of(walk, 0.99), 0.99);
  near(moment_of(walk, 1.25), 0.25);
});

test("a movement can be looked at beside the pedestal; others stay on it", () => {
  const stage = { at: [0, -0.975, -0.1], turn: 90 };
  assert.equal(stage_of({ stage }), stage);
  assert.equal(stage_of({}), stage_of(null)); // one and the same: nobody has to move
});
