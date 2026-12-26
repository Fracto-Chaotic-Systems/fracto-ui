import assert from "node:assert/strict";
import test from "node:test";
import {
  brow_shapes,
  from_lids,
} from "../src/pages/games/population/KitBrows.js";
import { round_eyes } from "../src/pages/games/population/KitEyes.js";

/** A ball of radius 1 about [0, 0, 0], its front cut off flat, as the model's iris is. */
function cut_ball() {
  const out = [];
  for (let a = 0; a <= 90; a += 3)
    for (let b = 0; b < 360; b += 30) {
      const t = (a * Math.PI) / 180,
        r = Math.sin(t),
        y = a < 26 ? -Math.cos((26 * Math.PI) / 180) : -Math.cos(t);
      out.push(
        r * Math.cos((b * Math.PI) / 180),
        y,
        r * Math.sin((b * Math.PI) / 180),
      );
    }
  return Float32Array.from(out);
}

test("a flat iris is laid on the ball, with the bulge of a cornea", () => {
  const ball = cut_ball(),
    shade = round_eyes(ball, [[0, 0, 0]]);
  const far = Array.from({ length: ball.length / 3 }, (_, i) =>
    Math.hypot(...ball.subarray(i * 3, i * 3 + 3)),
  );
  assert.ok(
    far.every((d) => d > 0.995 && d < 1.06),
    "round all over",
  );
  assert.ok(far[0] > 1.04, "highest in the middle");
  assert.ok(shade[0] === 1 && Math.min(...shade) < 0.6, "darker at the rim");
  const again = Float32Array.from(ball);
  round_eyes(again, [[0, 0, 0]]);
  assert.ok(
    again.every((x, i) => Math.abs(x - ball[i]) < 0.004),
    "a round eye stays as it is",
  );
});

test("a raised brow goes up whole, and the lid under it stays", () => {
  // a flat forehead facing -y: a grid 2 mm apart, the brow from 4 to 40 mm, 20 to 30 mm up
  const body = [],
    normal = [],
    roots = [];
  for (let x = -60; x <= 60; x += 2)
    for (let z = 0; z <= 80; z += 2) {
      if (Math.abs(x) >= 4 && Math.abs(x) <= 40 && z >= 20 && z <= 30)
        roots.push(body.length / 3);
      body.push(x / 1000, 0, z / 1000);
      normal.push(0, -1, 0);
    }
  const shapes = brow_shapes(
    Float32Array.from(body),
    Float32Array.from(normal),
    roots,
  );
  const lift = (i) =>
    Object.values(shapes).reduce((sum, list) => sum + list[i * 3 + 2], 0);
  const lifts = roots.map(lift);
  assert.ok(Math.min(...lifts) > 0.9 * Math.max(...lifts), "all of it alike");
  assert.ok(Math.max(...lifts) > 0.01);
  for (let i = 0; i < body.length / 3; i++) {
    if (body[i * 3 + 2] < 0.012) assert.equal(lift(i), 0, "the lid stays");
    assert.ok(lift(i) >= 0);
  }
});

test("the skin above a lid stretches evenly under a raised brow, and never comes forward", () => {
  // the fold: up from the lid's edge at 6 mm, back under the brow's ridge, then the forehead
  const profile = [];
  for (let z = 0; z <= 6; z += 2) profile.push([0, z, [0, -1, 0]]);
  for (let y = -2; y >= -8; y -= 2) profile.push([y, 8, [0, 0, -1]]);
  for (let z = 10; z <= 80; z += 2) profile.push([-8, z, [0, -1, 0]]);
  const body = [],
    normal = [],
    roots = [],
    lids = [],
    index = [],
    rows = profile.length;
  let columns = 0;
  for (let x = -60; x <= 60; x += 2, columns++)
    profile.forEach(([y, z, n], row) => {
      const i = body.length / 3;
      if (Math.abs(x) >= 4 && Math.abs(x) <= 40) {
        if (z >= 14 && z <= 24) roots.push(i);
        if (z === 6 && y === 0) lids.push(i);
      }
      body.push(x / 1000, y / 1000, z / 1000);
      normal.push(...n);
      if (columns && row)
        index.push(i, i - 1, i - rows, i - 1, i - rows - 1, i - rows);
    });
  const skin = Float32Array.from(body),
    source = Array.from({ length: body.length / 3 }, (_, i) => i),
    far = from_lids(skin, { index, source }, lids);
  assert.ok(lids.every((i) => far[i] === 0));
  const shapes = brow_shapes(skin, Float32Array.from(normal), roots, 1, far);
  const moved = (i, axis) =>
    Object.values(shapes).reduce((sum, list) => sum + list[i * 3 + axis], 0);
  assert.ok(Math.max(...roots.map((i) => moved(i, 2))) > 0.01);
  for (const i of lids) assert.equal(moved(i, 2), 0, "the lid stays");
  for (let i = 0; i < source.length; i++)
    if (normal[i * 3 + 2] < 0)
      assert.ok(Math.abs(moved(i, 1)) < 1e-9, "skin facing down goes up only");
});
