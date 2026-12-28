import assert from "node:assert/strict";
import test from "node:test";
import {
  hold_jaw,
  jaw_moves,
  jaw_turn,
  on_jaw,
} from "../src/pages/games/population/KitJaw.js";

// chin in the middle and at both sides, edge of the jaw, corner of the mouth, cheek, throat
const POINTS = [
  [0, -0.176, 1.03],
  [0.028, -0.163, 1.03],
  [-0.028, -0.163, 1.03],
  [0.06, -0.113, 1.04],
  [0.033, -0.171, 1.063],
  [0.06, -0.165, 1.09],
  [0, -0.07, 1.005],
];
const flat = (rows) => Float32Array.from(rows.flat());
const near = (a, b, by = 1e-5) => Math.abs(a - b) < by;
const part = () => ({
  count: POINTS.length,
  position: flat(POINTS),
  morphs: {},
});

test("the chin and the jaw are bone, the mouth and the cheeks are not", () => {
  const firm = on_jaw(part());
  for (const i of [0, 1, 2, 3]) assert.equal(firm[i], 1, `${i}`);
  for (const i of [4, 5]) assert.equal(firm[i], 0, `${i}`);
});

test("what draws at the face leaves the chin where it was", () => {
  const own = part(),
    body = own.position,
    moved = body.map((x) => x + 0.01);
  hold_jaw(own, body, moved);
  for (const i of [0, 1, 2, 3])
    for (let c = 0; c < 3; c++)
      assert.ok(near(moved[i * 3 + c], body[i * 3 + c]));
  for (const i of [4, 5])
    for (let c = 0; c < 3; c++)
      assert.ok(near(moved[i * 3 + c], body[i * 3 + c] + 0.01));
});

test("the chin turns in one piece with the lower teeth", () => {
  // lower teeth turned by 15 degrees about a joint far back
  const joint = [-0.03, 1.09],
    a = (15 * Math.PI) / 180,
    turned = (y, z) => [
      joint[0] + Math.cos(a) * (y - joint[0]) - Math.sin(a) * (z - joint[1]),
      joint[1] + Math.sin(a) * (y - joint[0]) + Math.cos(a) * (z - joint[1]),
    ],
    way = (y, z) => turned(y, z).map((v, c) => v - [y, z][c]),
    rows = [
      [0, -0.165, 1.06],
      [0.004, -0.16, 1.03],
      [-0.004, -0.09, 1.04],
      [0, -0.1, 1.065],
      [0.03, -0.12, 1.06],
    ],
    body = part();
  // the skin's own: right in the middle, too little beside it
  body.morphs.jawOpen = {
    d: flat(
      POINTS.map(([x, y, z]) => {
        const by = Math.abs(x) > 0.02 ? 0.6 : 1;
        return [0, ...way(y, z).map((v) => v * by)];
      }),
    ),
  };
  const kit = {
      parts: {
        body,
        teeth: {
          count: rows.length,
          position: flat(rows),
          morphs: {
            jawOpen: { d: flat(rows.map(([, y, z]) => [0, ...way(y, z)])) },
          },
        },
      },
    },
    told = jaw_turn(kit)([-0.17, 1.02]),
    right = way(-0.17, 1.02);
  assert.ok(near(told[0], right[0]) && near(told[1], right[1]));
  const { jawOpen } = jaw_moves(kit, {
    gain: new Float32Array(POINTS.length).fill(1),
    scale: 2,
  });
  for (const i of [0, 1, 2]) {
    const [, y, z] = POINTS[i],
      want = way(y, z);
    assert.ok(near(jawOpen[i * 3 + 1], 2 * want[0]), `${i}`);
    assert.ok(near(jawOpen[i * 3 + 2], 2 * want[1]), `${i}`);
  }
  // the cheek and the throat as in the model
  for (const i of [5, 6])
    assert.ok(near(jawOpen[i * 3 + 2], 2 * body.morphs.jawOpen.d[i * 3 + 2]));
  assert.deepEqual(jaw_moves({ parts: { body: part() } }, {}), {});
});
