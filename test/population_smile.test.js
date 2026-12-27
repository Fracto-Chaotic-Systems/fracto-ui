import assert from "node:assert/strict";
import test from "node:test";
import { normals_of } from "../src/pages/games/population/KitGenes.js";
import {
  fold_age,
  smile_places,
  smile_shapes,
  soften_cheeks,
} from "../src/pages/games/population/KitSmile.js";

const COLUMNS = 61,
  ROWS = 41,
  SMILES = ["mouthSmileLeft", "mouthSmileRight"];

/** The front of a round face, whose smiles move only the corners of the mouth. */
function small_kit() {
  const position = [],
    index = [],
    smiles = [[], []];
  for (let row = 0; row < ROWS; row++)
    for (let c = 0; c < COLUMNS; c++) {
      const out = ((c - 30) / 30) * 1.2,
        x = Math.sin(out) * 0.11,
        z = 1 + row * 0.004,
        i = row * COLUMNS + c;
      position.push(x, -0.06 - Math.cos(out) * 0.11, z);
      SMILES.forEach((_, eye) => {
        const side = eye ? -1 : 1,
          d = Math.hypot(x * side - 0.038, z - 1.062);
        const much = Math.max(0, 1 - d / 0.012);
        smiles[eye].push(side * 0.004 * much, 0.004 * much, 0.008 * much);
      });
      if (row && c)
        index.push(i - COLUMNS - 1, i - COLUMNS, i, i - COLUMNS - 1, i, i - 1);
    }
  const count = position.length / 3,
    everywhere = Uint32Array.from({ length: count }, (_, i) => i);
  return {
    parts: {
      body: {
        name: "body",
        count,
        position: Float32Array.from(position),
        index: Uint32Array.from(index),
        source: everywhere,
        morphs: Object.fromEntries(
          SMILES.map((name, eye) => [
            name,
            { d: Float32Array.from(smiles[eye]) },
          ]),
        ),
      },
    },
  };
}

const kit = small_kit(),
  part = kit.parts.body,
  normal = normals_of(part.position, part.index, part.source),
  shape = {
    parts: { body: part.position },
    scale: 1,
    gain: new Float32Array(part.count).fill(1),
  },
  young = smile_shapes(kit, shape, normal, 0.2),
  old = smile_shapes(kit, shape, normal, 1);
const every = (test) =>
  Array.from({ length: part.count }, (_, i) => i).filter((i) =>
    test(...part.position.subarray(i * 3, i * 3 + 3), i),
  );
/** How far a point comes out of the skin in a whole smile. */
const out_of = ({ moves }, i) =>
  SMILES.reduce(
    (sum, name) =>
      sum +
      [0, 1, 2].reduce(
        (dot, c) => dot + moves[name][i * 3 + c] * normal[i * 3 + c],
        0,
      ),
    0,
  );

test("the cheek comes out and rises, and the fold beside it stays behind", () => {
  const cheek = every(
      (x, y, z, i) =>
        x > 0 &&
        young.off[i] > 0.012 &&
        young.off[i] < 0.02 &&
        young.along[i] > 0.4 &&
        young.along[i] < 0.6,
    ),
    fold = every(
      (x, y, z, i) =>
        x > 0 &&
        Math.abs(young.off[i]) < 0.002 &&
        young.along[i] > 0.4 &&
        young.along[i] < 0.6,
    );
  assert.ok(cheek.length && fold.length);
  const mean = (list) =>
    list.reduce((sum, i) => sum + out_of(young, i), 0) / list.length;
  assert.ok(mean(cheek) > 0.004, `${mean(cheek)}`);
  assert.ok(mean(cheek) > mean(fold) + 0.004);
  for (const i of cheek)
    assert.ok(young.moves.mouthSmileLeft[i * 3 + 2] > 0.002);
});

test("the fold of an old face reaches further up, toward the nose", () => {
  const top = every(
    (x, y, z, i) =>
      x > 0 &&
      Math.abs(old.off[i]) < 0.002 &&
      old.along[i] > 0.1 &&
      old.along[i] < 0.25,
  );
  assert.ok(top.length);
  for (const i of top) assert.ok(out_of(old, i) < out_of(young, i));
  assert.equal(fold_age(0.3), 0);
  assert.equal(fold_age(1), 1);
});

test("each side smiles by itself, and nothing moves away from the cheeks", () => {
  for (const i of every((x) => x < -0.021))
    for (let c = 0; c < 3; c++)
      assert.equal(Math.abs(young.moves.mouthSmileLeft[i * 3 + c]), 0);
  // up at the brow
  for (const i of every((x, y, z) => z > 1.157))
    for (const name of SMILES)
      assert.ok(Math.abs(old.moves[name][i * 3 + 2]) < 1e-6);
});

test("the smile the kit came with is left as it was", () => {
  const again = small_kit().parts.body.morphs;
  for (const name of SMILES)
    assert.deepEqual(part.morphs[name].d, again[name].d);
});

test("a face without ledges beside the mouth keeps its form", () => {
  const body = part.position.slice();
  soften_cheeks(kit, body);
  assert.deepEqual(body, part.position);
});

test("the skin knows which shapes are its smiles", () => {
  const names = ["jawOpen", ...SMILES],
    { smileTurn, smileFold } = smile_places(part, old, names, part.count + 2);
  assert.equal(smileFold.length, (part.count + 2) * 3);
  const [left] = every((x) => x > 0.05),
    [right] = every((x) => x < -0.05);
  assert.equal(Math.floor(smileTurn[left * 4 + 3]), 1 + 128 * 2);
  assert.ok(smileTurn[left * 4 + 3] % 1 > 0.9);
  assert.ok(smileTurn[right * 4 + 3] % 1 < 0.01);
  assert.deepEqual(smile_places(part, old, ["jawOpen"], part.count), {});
});
