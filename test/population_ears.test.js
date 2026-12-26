import assert from "node:assert/strict";
import test from "node:test";
import { round_lobes } from "../src/pages/games/population/KitEars.js";

/** A lobe hanging straight down on each side: 60 mm long, drawn to a paper-thin point. */
function thin_lobes() {
  const position = [],
    joints = [],
    weights = [],
    index = [],
    AROUND = 12,
    ROWS = 41,
    skeleton = ["head"];
  ["l", "r"].forEach((side, s) => {
    for (let i = 1; i <= 4; i++) skeleton.push(`ear_lobe_0${i}_${side}`);
    const first = position.length / 3;
    for (let row = 0; row < ROWS; row++)
      for (let k = 0; k < AROUND; k++) {
        const t = row / (ROWS - 1),
          a = (k * 2 * Math.PI) / AROUND,
          down = Math.min(4, t * 4.4),
          low = Math.floor(down),
          rest = down - low,
          bone = (n) => (n ? s * 4 + n : 0);
        position.push(
          (s ? -1 : 1) * 0.12 + 0.003 * (1 - t) * Math.sin(a),
          0.01 * (1 - t) * Math.cos(a),
          -0.06 * t,
        );
        joints.push(bone(low), bone(Math.min(4, low + 1)), 0, 0);
        const w = Math.round(rest * 255);
        weights.push(255 - w, w, 0, 0);
        const i = first + row * AROUND + k,
          j = first + row * AROUND + ((k + 1) % AROUND);
        if (row) index.push(i, j, i - AROUND, j, j - AROUND, i - AROUND);
      }
  });
  const count = position.length / 3;
  return {
    body: Float32Array.from(position),
    kit: {
      joint: Object.fromEntries(skeleton.map((name, i) => [name, i])),
      parts: {
        body: {
          count,
          joints: Uint8Array.from(joints),
          weights: Uint8Array.from(weights),
          index,
          source: Array.from({ length: count }, (_, i) => i),
        },
      },
    },
  };
}

test("a lobe keeps its length and gets a round, fleshy end on both sides", () => {
  const { body, kit } = thin_lobes(),
    before = body.slice();
  const measure = (list, sign, from, to, axis) => {
    const at = [];
    for (let i = 0; i < list.length; i += 3)
      if (list[i] * sign > 0 && list[i + 2] < from && list[i + 2] > to)
        at.push(list[i + axis]);
    return Math.max(...at) - Math.min(...at);
  };
  round_lobes(kit, body);
  assert.ok(body.every(Number.isFinite));
  for (const sign of [1, -1]) {
    // 5 to 9 mm above the tip: thickness, then breadth
    assert.ok(measure(before, sign, -0.051, -0.055, 0) < 0.002);
    assert.ok(measure(body, sign, -0.051, -0.055, 0) > 0.006);
    assert.ok(measure(body, sign, -0.051, -0.055, 1) > 0.009);
  }
  const low = (list) =>
    list.filter((_, i) => i % 3 === 2).reduce((a, b) => Math.min(a, b));
  assert.ok(Math.abs(low(body) - low(before)) < 0.002);
  assert.deepEqual(
    body.slice(0, 36),
    before.slice(0, 36),
    "the ear above stays",
  );
});
