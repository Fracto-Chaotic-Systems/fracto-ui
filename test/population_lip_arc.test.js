import assert from "node:assert/strict";
import test from "node:test";
import {
  arch_of,
  cover_teeth,
  lay_lips,
} from "../src/pages/games/population/KitLipArc.js";
import { lip_edges } from "../src/pages/games/population/KitMouth.js";
import { keep_room, lip_room } from "../src/pages/games/population/KitNose.js";

/** A flat face with a mouth in it: a sheet that turns in at the lips and goes back to the palate. */
function flat_face() {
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
      // the mouth rises toward the palate
      position.push(
        Math.cos(a) * r,
        y,
        1.063 + Math.max(0, y + 0.174) * 0.42 + Math.sin(a) * r * 0.6,
      );
    }
  for (let ring = 1; ring < rings.length; ring++)
    for (let k = 0; k < AROUND; k++) {
      const next = (k + 1) % AROUND,
        [a, b] = [(ring - 1) * AROUND + k, (ring - 1) * AROUND + next],
        [c, d] = [ring * AROUND + k, ring * AROUND + next];
      index.push(a, b, d, a, d, c);
    }
  const count = position.length / 3;
  return {
    count,
    position: Float32Array.from(position),
    index: Uint32Array.from(index),
    source: Uint32Array.from({ length: count }, (_, i) => i),
  };
}
/** An arch of teeth, half 45 mm wide. */
const teeth = Float32Array.from(
  Array.from({ length: 61 }, (_, k) => ((k - 30) * Math.PI) / 60).flatMap((a) =>
    [...Array(21).keys()]
      .map((k) => 1.025 + k * 0.003)
      .flatMap((z) => [Math.sin(a) * 0.045, -0.107 - Math.cos(a) * 0.065, z]),
  ),
);
const part = flat_face(),
  { upper } = lip_edges(part),
  wide = (skin, row = upper) => Math.max(...row.map((i) => skin[i * 3])),
  corner = upper.reduce((a, b) =>
    part.position[b * 3] > part.position[a * 3] ? b : a,
  );

test("the corners of a wide mouth go back along the teeth, not apart", () => {
  const smile = part.position.map((x, k) => (k % 3 ? x : x * 1.5)),
    laid = smile.slice();
  lay_lips(part, arch_of(teeth), laid, 1);
  assert.ok(wide(laid) < wide(smile) - 0.002);
  assert.ok(laid[corner * 3 + 1] > smile[corner * 3 + 1] + 0.006);
  // the height is untouched, and further out the face stays
  for (let i = 0; i < part.count; i++) {
    assert.equal(laid[i * 3 + 2], smile[i * 3 + 2]);
    if (Math.abs(part.position[i * 3]) > 0.0899)
      assert.equal(laid[i * 3 + 1], smile[i * 3 + 1]);
  }
  const other = upper.reduce((a, b) =>
    part.position[b * 3] < part.position[a * 3] ? b : a,
  );
  assert.ok(laid[other * 3] > smile[other * 3] + 0.002);
  assert.ok(laid[other * 3 + 1] > smile[other * 3 + 1] + 0.006);
  // half of it is on the way there; without teeth nothing happens
  const half = smile.slice(),
    none = smile.slice();
  lay_lips(part, arch_of(teeth), half, 1, { much: 0.5 });
  assert.ok(half[corner * 3 + 1] < laid[corner * 3 + 1]);
  assert.ok(half[corner * 3 + 1] > smile[corner * 3 + 1]);
  lay_lips(part, arch_of(undefined), none, 1);
  assert.deepEqual(none, smile);
});

test("no tooth comes through the skin", () => {
  const arch = arch_of(teeth),
    skin = part.position.slice(),
    // below the lips, in the middle, pushed into the teeth
    chin = Array.from({ length: part.count }, (_, i) => i).filter(
      (i) =>
        Math.abs(part.position[i * 3]) < 0.02 &&
        part.position[i * 3 + 1] < -0.1795 &&
        part.position[i * 3 + 2] < 1.036 &&
        part.position[i * 3 + 2] > 1.025,
    );
  assert.ok(chin.length);
  for (const i of chin) skin[i * 3 + 1] = -0.16;
  cover_teeth(part, arch, skin, 1);
  for (const i of chin)
    assert.ok(skin[i * 3 + 1] < -0.166, `${skin[i * 3 + 1]}`);
});

test("a smile leaves room under the nose", () => {
  const points = [
      [0, -0.19, 1.0887], // the nose
      [0, -0.1876, 1.0758], // the lip
      [0, -0.183, 1.063],
      [0, -0.176, 1.038], // the chin
    ],
    own = { count: 4, position: Float32Array.from(points.flat()) },
    body = own.position,
    moved = body.slice();
  for (const i of [1, 2]) moved[i * 3 + 2] += 0.005;
  const rest = lip_room(own, body);
  keep_room(own, body, moved);
  assert.ok(lip_room(own, moved) > 0.8 * rest);
  assert.ok(moved[2] > body[2] && moved[1 * 3 + 2] < body[1 * 3 + 2] + 0.005);
  assert.equal(moved[3 * 3 + 2], body[3 * 3 + 2]);
  const calm = body.slice();
  keep_room(own, body, calm);
  assert.deepEqual(calm, body);
});

test("a smile stretches the lips only a little", () => {
  const rest = part.position.slice(),
    smile = rest.map((x, k) => (k % 3 ? x : x * 1.5)),
    free = smile.slice(),
    laid = smile.slice(),
    calm = rest.slice(),
    same = rest.slice(),
    arch = arch_of(teeth);
  lay_lips(part, arch, free, 1);
  lay_lips(part, arch, laid, 1, { before: rest });
  // narrower than it would be, and its corners less far back
  assert.ok(wide(laid) < wide(free) - 0.003);
  assert.ok(laid[corner * 3 + 1] < free[corner * 3 + 1] - 0.003);
  // but still wider than the same mouth at rest
  lay_lips(part, arch, calm, 1, { before: rest });
  assert.ok(wide(laid) > wide(calm) + 0.001);
  // and what does not stretch is laid as ever
  lay_lips(part, arch, same, 1);
  assert.deepEqual(calm, same);
});
