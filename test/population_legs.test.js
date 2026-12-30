import assert from "node:assert/strict";
import test from "node:test";
import {
  slim_thighs,
  tuck_arms,
  tuck_legs,
} from "../src/pages/games/population/KitLegs.js";

const RADIUS = 0.05,
  AT = { l: 0.1, r: -0.1 };
/** Rings round both legs at some heights. */
function rings(heights, radius) {
  const out = [];
  for (const x of Object.values(AT))
    for (const z of heights)
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * 2 * Math.PI;
        out.push(x + Math.cos(a) * radius, Math.sin(a) * radius, z);
      }
  return Float32Array.from(out);
}
const HEIGHTS = [0.05, 0.15, 0.2, 0.24, 0.27, 0.3];
/** A kit of two straight legs, and the widths of its skin by height with a hem at `hem`. */
function widths(hem) {
  const joint = {},
    joints = [];
  for (const [side, x] of Object.entries(AT))
    for (const [bone, z] of [
      ["thigh", 0.55],
      ["calf", 0.33],
      ["foot", 0.05],
    ]) {
      joint[`${bone}_${side}`] = joints.length / 3;
      joints.push(x, 0, z);
    }
  const position = rings(HEIGHTS, RADIUS),
    body = position.slice(),
    capri = rings([hem, 0.4, 0.6], RADIUS * 1.1);
  tuck_legs(
    { joint, parts: { body: { position } } },
    { body, capri },
    Float32Array.from(joints),
  );
  return HEIGHTS.map((_, row) =>
    ["l", "r"].map((side, leg) => {
      const i = (leg * HEIGHTS.length + row) * 12 * 3;
      return Math.hypot(body[i] - AT[side], body[i + 1]);
    }),
  );
}

test("skin that can be seen keeps its form, and what the pants hide narrows, on both legs", () => {
  const wide = widths(0.16);
  for (const row of [0, 1])
    for (const r of wide[row]) assert.ok(Math.abs(r - RADIUS) < 1e-6);
  for (const row of [3, 4, 5])
    for (const r of wide[row]) assert.ok(r < RADIUS * 0.5);
});

test("it goes by each docent's own hem: under short pants the calf stays", () => {
  const wide = widths(0.28);
  for (const row of [0, 1, 2, 3, 4])
    for (const r of wide[row]) assert.ok(Math.abs(r - RADIUS) < 1e-6);
});

test("a kit without pants stays as it is", () => {
  const body = rings(HEIGHTS, RADIUS),
    before = body.slice();
  tuck_legs({ joint: {}, parts: {} }, { body }, new Float32Array(0));
  assert.deepEqual(body, before);
});

test("where the skin would end below the hem, it is drawn up to end inside", () => {
  const joint = {},
    joints = [];
  for (const [side, x] of Object.entries(AT))
    for (const [bone, z] of [
      ["thigh", 0.55],
      ["calf", 0.33],
      ["foot", 0.05],
    ]) {
      joint[`${bone}_${side}`] = joints.length / 3;
      joints.push(x, 0, z);
    }
  const position = rings(HEIGHTS, RADIUS),
    body = position.slice(),
    capri = rings([0.31, 0.45, 0.6], RADIUS * 1.1);
  tuck_legs(
    { joint, parts: { body: { position } } },
    { body, capri },
    Float32Array.from(joints),
  );
  const high = HEIGHTS.map((_, row) => body[row * 12 * 3 + 2]);
  assert.ok(high.at(-1) > 0.33, `${high.at(-1)}`);
  assert.ok(Math.abs(high[2] - 0.2) < 1e-6); // the calf below stays
  high.forEach((z, i) => assert.ok(!i || z > high[i - 1]));
});

test("the pants are slimmer where the skirt hides them, and only there", () => {
  const joint = {},
    joints = [];
  for (const [side, x] of Object.entries(AT))
    for (const [bone, z] of [
      ["thigh", 0.7],
      ["calf", 0.33],
      ["foot", 0.05],
    ]) {
      joint[`${bone}_${side}`] = joints.length / 3;
      joints.push(x, 0, z);
    }
  const heights = [0.25, 0.4, 0.48, 0.53, 0.6],
    capri = rings(heights, RADIUS),
    skirt = [];
  for (const z of [0.5, 0.6, 0.7])
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * 2 * Math.PI;
      skirt.push(Math.cos(a) * 0.2, Math.sin(a) * 0.15, z);
    }
  const parts = { capri, skirt: Float32Array.from(skirt) },
    before = parts.skirt.slice();
  slim_thighs({ joint }, parts, Float32Array.from(joints));
  assert.deepEqual(parts.skirt, before);
  for (const [leg, x] of Object.values(AT).entries())
    heights.forEach((z, row) => {
      const i = (leg * heights.length + row) * 12 * 3,
        r = Math.hypot(capri[i] - x, capri[i + 1]);
      if (z < 0.488) assert.ok(Math.abs(r - RADIUS) < 1e-6, `${z}: ${r}`);
      else assert.ok(r < RADIUS - 0.012 && r > RADIUS * 0.6, `${z}: ${r}`);
    });
});

test("the skin of an arm is slimmer inside the sleeve, by each docent's own sleeve", () => {
  const joint = { upperarm_l: 0, lowerarm_l: 1, lowerarm_twist_01_l: 2 },
    joints = Float32Array.from([0.1, 0, 0.9, 0.3, 0, 0.9, 0.35, 0, 0.9]);
  // round an arm that points to the side
  const tube = (along, radius) =>
    along.flatMap((x) =>
      Array.from({ length: 32 }, (_, k) => {
        const a = (k / 32) * 2 * Math.PI;
        return [0.1 + x, Math.cos(a) * radius, 0.9 + Math.sin(a) * radius];
      }).flat(),
    );
  const all_arm = (positions) => {
    const count = positions.length / 3;
    return {
      count,
      joints: new Uint8Array(count * 4),
      weights: Uint8Array.from({ length: count * 4 }, (_, i) =>
        i % 4 ? 0 : 255,
      ),
    };
  };
  const at = [0.04, 0.08, 0.15];
  for (const [sleeve, slim] of [
    [0.13, [true, true, false]],
    [0.07, [true, false, false]],
  ]) {
    const body = Float32Array.from(tube(at, 0.03)),
      bodice = Float32Array.from(tube([0.02, sleeve], 0.04));
    tuck_arms(
      { joint, parts: { body: all_arm(body), bodice: all_arm(bodice) } },
      { body, bodice },
      joints,
    );
    at.forEach((x, row) => {
      const i = row * 32 * 3,
        r = Math.hypot(body[i + 1], body[i + 2] - 0.9);
      assert.ok(Math.abs(body[i] - 0.1 - x) < 1e-6);
      if (slim[row]) assert.ok(r < 0.026, `${sleeve} ${x}: ${r}`);
      else assert.ok(Math.abs(r - 0.03) < 1e-6, `${sleeve} ${x}: ${r}`);
    });
  }
});
