import assert from "node:assert/strict";
import test from "node:test";
import { free_lip, lip_room } from "../src/pages/games/population/KitNose.js";

// down the middle of the face: bridge, tip, underside of the nose, lip, mouth, chin; and a cheek
const POINTS = [
  [0, -0.185, 1.15],
  [0, -0.207, 1.103],
  [0, -0.19, 1.0887],
  [0, -0.1876, 1.0758],
  [0, -0.183, 1.063],
  [0, -0.176, 1.038],
  [0.06, -0.15, 1.09],
];
const kit = () => ({
  parts: {
    body: {
      count: POINTS.length,
      position: Float32Array.from(POINTS.flat()),
    },
  },
});
const near = (a, b) => Math.abs(a - b) < 1e-6;

/** The face with its nose so much lower. */
function face(lower) {
  const own = kit(),
    body = own.parts.body.position.slice();
  body[1 * 3 + 2] -= lower;
  body[2 * 3 + 2] -= lower;
  return { own, body };
}

test("a nose close to the lip goes up; the mouth, the chin and the cheek stay", () => {
  const { own, body } = face(0.0045),
    was = body.slice();
  free_lip(own, body);
  assert.ok(lip_room(own.parts.body, body) > 0.0112);
  assert.ok(body[1 * 3 + 2] > was[1 * 3 + 2]);
  for (const i of [0, 3, 4, 5, 6])
    assert.ok(near(body[i * 3 + 2], was[i * 3 + 2]), `${i}`);
});

test("the closer they were, the closer they still are, and enough room stays as it is", () => {
  const room = (lower) => {
    const { own, body } = face(lower);
    free_lip(own, body);
    return lip_room(own.parts.body, body);
  };
  assert.ok(room(0.005) < room(0.003));
  assert.ok(room(0.003) < room(0.001));
  assert.ok(near(room(-0.004), 0.0169));
});

test("a kit without a face is left alone", () => {
  const own = {
      parts: { body: { count: 1, position: Float32Array.from([0, 0, 0]) } },
    },
    body = Float32Array.from([1, 2, 3]);
  free_lip(own, body);
  assert.deepEqual([...body], [1, 2, 3]);
});
