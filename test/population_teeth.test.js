import assert from "node:assert/strict";
import test from "node:test";
import {
  arch_share,
  bend_teeth,
  raise_teeth,
  teeth_rise,
} from "../src/pages/games/population/KitTeeth.js";

const near = (a, b, by = 1e-6) => Math.abs(a - b) < by;

test("the rows of teeth stand in an arch, their front and their ends where they were", () => {
  // front, canine, premolar, last tooth, throat; and the canine of the other side
  const was = Float32Array.from([
      0, -0.167, 1.07, 0.0242, -0.1597, 1.07, 0.0296, -0.146, 1.07, 0.0337,
      -0.118, 1.07, 0.01, -0.09, 1.07, -0.0242, -0.1597, 1.07,
    ]),
    kit = bend_teeth({
      parts: {
        teeth: { position: was },
        body: { position: was },
      },
    }),
    now = kit.parts.teeth.position,
    at = (i, c) => now[i * 3 + c];
  for (const i of [0, 3, 4])
    for (const c of [0, 1, 2])
      assert.ok(near(at(i, c), was[i * 3 + c]), `${i}`);
  // the canine goes back, and a little inward; both sides alike; no height changes
  assert.ok(at(1, 1) > was[4] + 0.003 && at(1, 0) < was[3]);
  assert.ok(near(at(5, 0), -at(1, 0)) && near(at(5, 1), at(1, 1)));
  for (let i = 0; i < 6; i++) assert.ok(near(at(i, 2), 1.07));
  // on one ellipse
  for (const i of [0, 1, 2, 3])
    assert.ok(
      near(
        (at(i, 0) / 0.0337) ** 2 + ((-0.118 - at(i, 1)) / 0.049) ** 2,
        1,
        0.07,
      ),
      `${i}`,
    );
  // the skin is not touched, nor the numbers that were read
  assert.equal(kit.parts.body.position, was);
  assert.ok(near(was[4], -0.1597));
});

test("it bends smoothly, and a kit without teeth is left alone", () => {
  let last = arch_share(0, 0.049);
  for (let turn = 0; turn <= 90; turn++) {
    const a = (turn * Math.PI) / 180,
      now = arch_share(0.04 * Math.sin(a), 0.04 * Math.cos(a));
    assert.ok(now <= 1 + 1e-9 && now > 0.8);
    assert.ok(Math.abs(now - last) < 0.012, `${turn}`);
    last = now;
  }
  const kit = { parts: {} };
  assert.equal(bend_teeth(kit), kit);
});

test("the tongue lies lower in front, and stays at its root", () => {
  const kit = bend_teeth({
      parts: {
        tongue: {
          position: Float32Array.from([0, -0.16, 1.07, 0, -0.08, 1.07]),
        },
      },
    }),
    now = kit.parts.tongue.position;
  assert.ok(now[2] < 1.066 && now[1] > -0.16);
  assert.ok(near(now[5], 1.07) && near(now[4], -0.08));
});

test("teeth go up, more under a high lip, and the skin stays", () => {
  // a mouth as in population_lip_arc.test.js, and two upper front teeth
  const position = [],
    index = [],
    AROUND = 24,
    rings = [];
  for (let k = 0; k < 12; k++) rings.push([0.09 - k * 0.005, -0.18]);
  rings.push([0.031, -0.182], [0.029, -0.181], [0.027, -0.178]);
  for (let y = -0.174; y < -0.074; y += 0.004) rings.push([0.024, y]);
  for (const [r, y] of rings)
    for (let k = 0; k < AROUND; k++) {
      const a = (k / AROUND) * 2 * Math.PI;
      position.push(
        Math.cos(a) * r,
        y,
        1.051 + Math.max(0, y + 0.174) * 0.52 + Math.sin(a) * r * 0.6,
      );
    }
  for (let ring = 1; ring < rings.length; ring++)
    for (let k = 0; k < AROUND; k++) {
      const next = (k + 1) % AROUND,
        [a, b] = [(ring - 1) * AROUND + k, (ring - 1) * AROUND + next],
        [c, d] = [ring * AROUND + k, ring * AROUND + next];
      index.push(a, b, d, a, d, c);
    }
  const count = position.length / 3,
    teeth = Float32Array.from([0.005, -0.166, 1.065, -0.005, -0.166, 1.065]),
    kit = {
      parts: {
        body: {
          count,
          position: Float32Array.from(position),
          index: Uint32Array.from(index),
          source: Uint32Array.from({ length: count }, (_, i) => i),
        },
        teeth: { count: 2, position: teeth },
      },
    },
    rise = (lip) => {
      const parts = {
          body: kit.parts.body.position.map((x, k) => x + (k % 3 === 2) * lip),
          teeth: teeth.slice(),
        },
        body = parts.body.slice(),
        up = teeth_rise(kit, parts);
      raise_teeth(kit, parts);
      assert.ok(near(parts.teeth[2] - teeth[2], up));
      assert.deepEqual(parts.body, body);
      return up;
    };
  assert.ok(rise(-0.02) > 0); // all of them go up
  assert.ok(rise(0.02) > rise(-0.02) && rise(0.02) < 0.005);
  assert.equal(teeth_rise({ parts: {} }, {}), 0);
});
