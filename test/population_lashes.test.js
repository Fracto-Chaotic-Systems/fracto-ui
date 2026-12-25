import assert from "node:assert/strict";
import test from "node:test";
import {
  grow_lashes,
  lash_surface,
  place_on,
} from "../src/pages/games/population/KitLashes.js";

// one eye: a ball at the origin, five vertices on each lid's edge
const edge = (z) =>
  [-2, -1, 0, 1, 2].map((x) => [x * 0.008, -0.026 + x * x * 0.001, z]);
const points = [...edge(0.01), ...edge(-0.01)];
function setting(genes = {}) {
  const count = points.length,
    shut = new Float32Array(count * 3);
  for (let i = 0; i < 5; i++) shut[i * 3 + 2] = -0.02; // the upper lid comes down
  const body = {
    count,
    joints: new Uint8Array(count * 4),
    weights: new Uint8Array(count * 4).fill(255),
    morphs: {
      shut: { i: null, d: shut },
      smile: { i: null, d: new Float32Array(count * 3) },
    },
  };
  return {
    kit: {
      parts: { body },
      joint: { eye_l: 0 },
      height: { gene: "stature" },
      lash_lines: { upper_l: [0, 1, 2, 3, 4], lower_l: [5, 6, 7, 8, 9] },
    },
    genome: {
      stature: 1.3,
      "lash.count": 100,
      "lash.length": 0.01,
      "lash.lower": 0.5,
      "lash.curl": 0.5,
      "lash.thick": 0.4,
      "lash.flare": 0.5,
      "hair.h": 20,
      "hair.s": 0.8,
      "hair.v": 0.5,
      ...genes,
    },
    shape: {
      parts: { body: new Float32Array(points.flat()) },
      joints: new Float32Array(3),
      gain: new Float32Array(count).fill(1),
      scale: 1,
    },
  };
}
const grow = (genes, id = "W1-A") => {
  const { kit, genome, shape } = setting(genes);
  return grow_lashes(kit, genome, shape, id);
};
const long = ({ points: p }) =>
  Math.hypot(...p.at(-1).map((x, k) => x - p[0][k]));
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

test("a place between vertices has shares that add up to one", () => {
  for (const at of [0, 0.13, 0.5, 0.99, 1])
    assert.ok(
      Math.abs(place_on(5, at).reduce((s, [, w]) => s + w, 0) - 1) < 1e-9,
    );
});

test("both lids carry lashes, as many and as long as the genes say", () => {
  const lashes = grow(),
    upper = lashes.filter((l) => l.name === "upper_l"),
    lower = lashes.filter((l) => l.name === "lower_l");
  assert.equal(upper.length, 100);
  assert.equal(lower.length, 60);
  assert.ok(mean(upper.map(long)) > 1.5 * mean(lower.map(long)));
  assert.ok(
    mean(grow({ "lash.length": 0.016 }).map(long)) >
      1.4 * mean(lashes.map(long)),
  );
});

test("the same docent has the same lashes, another one others", () => {
  assert.deepEqual(grow(), grow());
  assert.notDeepEqual(grow()[0].points, grow({}, "W1-B")[0].points);
});

test("a closing lid carries its lashes down with it", () => {
  const { kit, genome, shape } = setting(),
    out = lash_surface(kit, genome, shape, "W1-A", true);
  assert.deepEqual(Object.keys(out.moves), ["shut"]);
  assert.ok([...out.position, ...out.moves.shut].every(Number.isFinite));
  const per = out.count / 160,
    tip = (50 * per + per - 1) * 3 + 2,
    root = 50 * per * 3 + 2;
  const rise = (by) =>
    out.position[tip] +
    by * out.moves.shut[tip] -
    out.position[root] -
    by * out.moves.shut[root];
  assert.ok(rise(0) > 0 && rise(1) < 0);
});

test("without lines or genes there are none", () => {
  const { kit, genome, shape } = setting();
  assert.equal(
    lash_surface({ ...kit, lash_lines: undefined }, genome, shape, "a", true),
    null,
  );
});
