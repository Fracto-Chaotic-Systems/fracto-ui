import assert from "node:assert/strict";
import test from "node:test";
import {
  eyebrow_surface,
  grow_eyebrows,
  make_patch,
  swatch_side,
} from "../src/pages/games/population/KitEyebrows.js";

// a flat forehead facing -y, a grid 5 mm apart, and the left brow's line across it
const WIDE = 41,
  HIGH = 17,
  STEP = 0.005;
const vertex = (i, j) => j * WIDE + i;
function setting(genes = {}) {
  const count = WIDE * HIGH,
    body = new Float32Array(count * 3),
    index = [];
  for (let j = 0; j < HIGH; j++)
    for (let i = 0; i < WIDE; i++) {
      body.set([(i - 20) * STEP, 0, (j - 8) * STEP], vertex(i, j) * 3);
      if (i && j)
        index.push(
          ...[vertex(i - 1, j - 1), vertex(i, j - 1), vertex(i, j)],
          ...[vertex(i - 1, j - 1), vertex(i, j), vertex(i - 1, j)],
        );
    }
  const up = new Float32Array(count * 3).map((_, i) =>
    i % 3 === 2 ? 0.01 : 0,
  );
  const line = (sign) =>
    [3, 5, 7, 9, 11, 13, 15, 17, 18].map((i) => ({
      at: [vertex(20 + sign * i, 8)],
      by: [1],
    }));
  return {
    kit: {
      parts: {
        body: {
          count,
          index,
          source: Array.from({ length: count }, (_, i) => i),
          joints: new Uint8Array(count * 4),
          weights: new Uint8Array(count * 4).fill(255),
          morphs: { raise: { i: null, d: up } },
        },
      },
      height: { gene: "stature" },
      brow_lines: { l: line(1), r: line(-1) },
    },
    genome: {
      stature: 1.3,
      age: 0.7,
      "brow.density": 40,
      "brow.width": 12,
      "brow.reach": 0.95,
      "brow.arch": 0,
      "brow.tilt": 0,
      "brow.taper": 0.4,
      "brow.length": 0.012,
      "brow.thick": 0.4,
      "brow.stray": 8,
      "brow.lift": 0.13,
      "brow.swatch_at": 0.36,
      "brow.swatch_angle": 48,
      "brow.swatch_width": 5.8,
      "hair.h": 20,
      "hair.s": 0.8,
      "hair.v": 0.5,
      ...genes,
    },
    shape: {
      parts: { body },
      body_normal: new Float32Array(count * 3).map((_, i) =>
        i % 3 === 1 ? -1 : 0,
      ),
      gain: new Float32Array(count).fill(1),
      scale: 1,
    },
  };
}
const grow = (genes, id = "W1-A") => {
  const { kit, genome, shape } = setting(genes);
  return grow_eyebrows(kit, genome, shape, id);
};

test("any first ranks of the patch are spread evenly, over its edges too", () => {
  const patch = make_patch(64);
  for (const n of [8, 16, 32, 64]) {
    const near = patch.slice(0, n).map((p, i) =>
      Math.min(
        ...patch.slice(0, n).flatMap((q, j) => {
          if (i === j) return [];
          const [x, y] = p.map((c, k) => Math.abs(c - q[k]));
          return [Math.hypot(Math.min(x, 1 - x), Math.min(y, 1 - y))];
        }),
      ),
    );
    assert.ok(Math.min(...near) > 0.55 / Math.sqrt(n), `${n} places`);
  }
});

test("denser and wider brows have more hairs", () => {
  const usual = grow().hairs.length;
  assert.ok(
    Math.abs(grow({ "brow.density": 20 }).hairs.length / usual - 0.5) < 0.1,
  );
  assert.ok(grow({ "brow.width": 18 }).hairs.length > 1.3 * usual);
});

test("hairs start on the skin and lie on it; both sides have a brow", () => {
  const { hairs } = grow();
  assert.ok(
    hairs.every(({ points }) =>
      points.slice(1).every(([, y]) => y < 0 && y > -0.006),
    ),
  );
  const left = hairs.filter(({ points }) => points[0][0] > 0).length;
  assert.ok(Math.abs(left / hairs.length - 0.5) < 0.08);
  assert.deepEqual(grow().hairs[5].points, hairs[5].points);
});

test("a brow moves with its skin and stands up in alarm", () => {
  const { kit, genome, shape } = setting(),
    out = eyebrow_surface(kit, genome, shape, "W1-A", true);
  assert.deepEqual(Object.keys(out.moves).sort(), ["hairAlert", "raise"]);
  for (let i = 0; i < out.count; i++)
    assert.ok(Math.abs(out.moves.raise[i * 3 + 2] - 0.01) < 1e-6);
  const tips = [];
  for (let i = 6; i < out.count; i += 7)
    tips.push(out.moves.hairAlert[i * 3 + 1]);
  assert.ok(tips.reduce((a, b) => a + b, 0) / tips.length < -0.004);
  assert.ok(Math.max(...out.shade) > 0.2 && out.shade[0] === 0);
});

test("the streak is a line on one brow, up and away from the nose", () => {
  const { kit, genome, shape } = setting();
  assert.equal(grow_eyebrows(kit, genome, shape, "a").streak.length, 0);
  for (const [side, sign] of [
    ["l", 1],
    ["r", -1],
  ]) {
    const { streak } = grow_eyebrows(kit, genome, shape, "a", side);
    assert.ok(streak.length > 40);
    const first = streak[2].points[0],
      last = streak.at(-3).points.at(-1),
      x = (last[0] - first[0]) * sign,
      z = last[2] - first[2];
    assert.ok(streak.every(({ points }) => points[0][0] * sign > 0));
    assert.ok(x > 0 && z > 0 && Math.abs(Math.atan2(z, x) - 0.84) < 0.2);
    // much longer than wide
    const off = streak.map(({ points: [p] }) =>
      Math.abs(
        ((p[2] - first[2]) * x - (p[0] - first[0]) * sign * z) /
          Math.hypot(x, z),
      ),
    );
    assert.ok(Math.max(...off) < 0.4 * Math.hypot(x, z));
  }
});

test("the streak is on the side of the swatch, or where a middle one falls", () => {
  const kit = {
    hair: {
      swatches: {
        placements: {
          left: { turn: 28 },
          right: { turn: -55 },
          middle: { turn: 0 },
        },
      },
    },
  };
  const hair = (x) => ({
    swatch: { first: 1 },
    rest: { points: new Float32Array(60).map((_, i) => (i % 3 ? 0 : x)) },
  });
  const side = (name, x) => swatch_side(kit, { "hair.swatch": name }, hair(x));
  assert.deepEqual(
    [side("left", -1), side("right", 1), side("middle", 1), side("middle", -1)],
    ["l", "r", "l", "r"],
  );
  assert.equal(
    swatch_side(kit, { "hair.swatch": "left" }, { swatch: null }),
    null,
  );
});
