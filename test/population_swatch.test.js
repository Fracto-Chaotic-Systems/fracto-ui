import assert from "node:assert/strict";
import test from "node:test";
import {
  SWATCH_VALUES,
  pose_swatch,
  swatch_moves,
  swatch_patch,
} from "../src/pages/games/population/KitSwatch.js";
import { HAIR_POINTS } from "../src/pages/games/population/KitMath.js";

/** A round head of 0.15 m about (0, 0, 1.1), with a swatch of two locks at the front. */
function head(length = 0.25) {
  const centre = [0, 0, 1.1],
    radius = 0.15,
    p = [];
  for (let a = 0; a < 48; a++)
    for (let e = -11; e <= 12; e++) {
      const x = (a / 24) * Math.PI,
        y = (e / 24) * Math.PI;
      p.push([
        radius * Math.sin(x) * Math.cos(y),
        -radius * Math.cos(x) * Math.cos(y),
        centre[2] + radius * Math.sin(y),
      ]);
    }
  const surface = { p };
  const settle = (q, layer) => {
    const v = q.map((x, k) => x - centre[k]),
      l = Math.hypot(...v),
      n = v.map((x) => x / l);
    if (l < radius + layer)
      n.forEach((x, k) => (q[k] = centre[k] + x * (radius + layer)));
    return n;
  };
  const points = new Float32Array(2 * HAIR_POINTS * 3),
    normals = new Float32Array(points.length),
    clump = new Float32Array(2).fill(0.75);
  for (let row = 0; row < 2; row++)
    for (let s = 0; s < HAIR_POINTS; s++) {
      // swept back over the crown
      const a = 0.9 + (s / (HAIR_POINTS - 1)) * (length / radius),
        at = (row * HAIR_POINTS + s) * 3;
      const n = [0, -Math.cos(a), Math.sin(a)];
      points.set(
        [
          0.01 + row * 0.02,
          n[1] * radius * 1.03,
          centre[2] + n[2] * radius * 1.03,
        ],
        at,
      );
      normals.set(n, at);
    }
  const body = { centre, radius, surface, settle, brow_z: 1.16 };
  return { swatch: { first: 0, count: 2, body }, points, normals, clump };
}
const lock = (points, row) =>
  Array.from({ length: HAIR_POINTS }, (_, s) => [
    ...points.slice(
      (row * HAIR_POINTS + s) * 3,
      (row * HAIR_POINTS + s) * 3 + 3,
    ),
  ]);
const long = (line) =>
  line
    .slice(1)
    .reduce(
      (sum, p, i) => sum + Math.hypot(...p.map((x, k) => x - line[i][k])),
      0,
    );
const posed = (values, h = head()) => {
  pose_swatch(h.swatch, h.points, h.normals, h.clump, values);
  return h;
};

test("the swatch points where it is told, from its own root and at its own length", () => {
  const before = head();
  for (const [name, axis, sign] of [
    ["swatchLeft", 0, 1],
    ["swatchRight", 0, -1],
    ["swatchAhead", 1, -1],
    ["swatchUp", 2, 1],
  ]) {
    const { points } = posed({ [name]: 1 });
    for (const row of [0, 1]) {
      const was = lock(before.points, row),
        now = lock(points, row);
      assert.deepEqual(now[0], was[0], `${name} leaves the root`);
      assert.ok(points.every(Number.isFinite));
      assert.ok(
        Math.abs(long(now) / long(was) - 1) < 0.15,
        `${name} changes the length`,
      );
      assert.ok((now.at(-1)[axis] - now[0][axis]) * sign > 0.1, name);
    }
  }
});

test("a wipe begins and ends at rest and crosses the brow in between", () => {
  const rest = head();
  for (const swatchWipe of [0, 1])
    posed({ swatchWipe }).points.forEach((x, i) =>
      assert.ok(Math.abs(x - rest.points[i]) < 1e-4),
    );
  const tip = (w) => lock(posed({ swatchWipe: w }).points, 0).at(-1);
  const [first, middle, last] = [0.24, 0.46, 0.7].map(tip);
  assert.ok(first[0] > 0.04 && last[0] < -0.02, "from side to side");
  for (const p of [first, middle, last]) {
    assert.ok(p[2] < 1.16, "down on the brow");
    assert.ok(p[1] < 0, "at the front");
    assert.ok(Math.hypot(p[0], p[1], p[2] - 1.1) > 0.149, "outside the head");
  }
});

test("only what the swatch does alone needs its own working out", () => {
  assert.equal(swatch_moves({ hairAlert: 1, swatchGlow: 1 }), false);
  assert.equal(swatch_moves({ swatchUp: 0.2 }), true);
  assert.equal(swatch_moves({ swatchWipe: 0.2 }), true);
  assert.ok(SWATCH_VALUES.includes("swatchSparkle"));
});

test("a placement finds hair wherever the hairline is", () => {
  const centre = [0, 0, 0],
    roots = [];
  for (let a = 0; a < 36; a++)
    for (let e = 4; e <= 9; e++) {
      const x = (a / 18) * Math.PI,
        y = (e / 18) * Math.PI;
      roots.push([
        Math.sin(x) * Math.cos(y),
        -Math.cos(x) * Math.cos(y),
        Math.sin(y),
      ]);
    }
  const front = swatch_patch(
    { turn: 0, rise: 0, long: 0.4, wide: 0.25 },
    {},
    centre,
    roots,
  );
  const inside = roots.filter(front);
  assert.ok(inside.length > 0 && inside.length < roots.length / 4);
  assert.ok(inside.every((p) => p[1] < 0 && Math.abs(p[0]) < 0.4));
  const wide = swatch_patch(
    { turn: 0, rise: 0, long: 0.4, wide: 0.25 },
    { width: 1.6 },
    centre,
    roots,
  );
  assert.ok(roots.filter(wide).length > inside.length);
});
