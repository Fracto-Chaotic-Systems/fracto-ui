import assert from "node:assert/strict";
import test from "node:test";
import {
  arch_share,
  bend_teeth,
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
