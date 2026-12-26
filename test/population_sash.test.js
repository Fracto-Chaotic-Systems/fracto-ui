import assert from "node:assert/strict";
import test from "node:test";
import {
  prepare_sash,
  split_edges,
  tie_sash,
} from "../src/pages/games/population/KitSash.js";

const ROUND = 48;
/** Cloth round the waist, an outside and a lining, closed at its two edges. */
function tube(radius, low, high, rows, joint) {
  const position = [],
    index = [],
    at = (layer, row, k) => (layer * rows + row) * ROUND + (k % ROUND);
  for (const layer of [0, 1])
    for (let row = 0; row < rows; row++)
      for (let k = 0; k < ROUND; k++) {
        const a = (k / ROUND) * 2 * Math.PI,
          r = radius - layer * 0.004;
        position.push(
          Math.sin(a) * r,
          -Math.cos(a) * r,
          low + ((high - low) * row) / (rows - 1),
        );
      }
  for (const layer of [0, 1])
    for (let row = 1; row < rows; row++)
      for (let k = 0; k < ROUND; k++) {
        const [a, b, c, d] = [
          at(layer, row - 1, k),
          at(layer, row - 1, k + 1),
          at(layer, row, k + 1),
          at(layer, row, k),
        ];
        index.push(...(layer ? [a, c, b, a, d, c] : [a, b, c, a, c, d]));
      }
  for (const row of [0, rows - 1])
    for (let k = 0; k < ROUND; k++) {
      const [a, b, c, d] = [
        at(0, row, k),
        at(0, row, k + 1),
        at(1, row, k + 1),
        at(1, row, k),
      ];
      index.push(...(row ? [a, b, c, a, c, d] : [a, c, b, a, d, c]));
    }
  const count = position.length / 3;
  return {
    count,
    position: Float32Array.from(position),
    source: Uint16Array.from({ length: count }, (_, i) => i),
    index: Uint16Array.from(index),
    joints: Uint8Array.from({ length: count * 4 }, (_, i) =>
      i % 4 ? 0 : joint,
    ),
    weights: Uint8Array.from({ length: count * 4 }, (_, i) =>
      i % 4 ? 0 : 255,
    ),
    masks: {},
  };
}
const dressed = () => ({
  parts: {
    bodice: tube(0.13, 0.68, 0.9, 23, 1),
    skirt: tube(0.135, 0.45, 0.72, 40, 2),
    sash: tube(0.16, 0.675, 0.735, 7, 3), // 30 mm too wide
  },
  changes: {},
});
const shape = (kit) =>
  Object.fromEntries(
    Object.entries(kit.parts).map(([name, part]) => [
      name,
      part.position.slice(),
    ]),
  );
const radii = (list, from, to) => {
  const out = [];
  for (let i = 0; i < list.length; i += 3)
    if (list[i + 2] >= from && list[i + 2] <= to)
      out.push(Math.hypot(list[i], list[i + 1]));
  return out;
};

test("a sash that is too wide is pulled tight and takes the cloth in", () => {
  const kit = prepare_sash(dressed()),
    parts = shape(kit);
  tie_sash(kit, parts, { weight: 0.3 });
  const sash = radii(parts.sash, 0, 1),
    under = Math.max(
      ...radii(parts.bodice, 0.69, 0.72),
      ...radii(parts.skirt, 0.69, 0.72),
    );
  assert.ok(Math.max(...sash) < 0.13, "narrower than the tunic was");
  assert.ok(Math.min(...sash) > under, "no cloth comes through");
  assert.ok(Math.min(...sash) - under < 0.006, "and none hangs loose");
});

test("the cloth gathers beside the sash and is as before farther off", () => {
  const kit = prepare_sash(dressed()),
    parts = shape(kit);
  tie_sash(kit, parts, { weight: 0.3 });
  const spread = (list) => Math.max(...list) - Math.min(...list),
    was = spread(radii(kit.parts.bodice.position, 0.74, 0.745));
  assert.ok(spread(radii(parts.bodice, 0.74, 0.745)) > was + 0.003);
  assert.deepEqual(
    radii(parts.bodice, 0.82, 0.9),
    radii(kit.parts.bodice.position, 0.82, 0.9),
  );
});

test("a docent keeps its folds, and another has others", () => {
  const kit = prepare_sash(dressed()),
    folds = (genome) => {
      const parts = shape(kit);
      tie_sash(kit, parts, genome);
      return parts.bodice;
    };
  assert.deepEqual(folds({ weight: 0.3 }), folds({ weight: 0.3 }));
  assert.notDeepEqual(folds({ weight: 0.3 }), folds({ weight: 0.4 }));
});

test("cloth under the sash moves with it", () => {
  const { bodice } = prepare_sash(dressed()).parts;
  for (let i = 0; i < bodice.count; i++) {
    if (Math.abs(bodice.position[i * 3 + 2] - 0.705) > 0.015) continue;
    assert.equal(bodice.joints[i * 4], 3);
    assert.equal(bodice.weights[i * 4], 255);
  }
});

test("splitting edges leaves no cracks and carries the changes along", () => {
  const kit = dressed(),
    { bodice } = kit.parts,
    d = Float32Array.from(bodice.position, () => 0.01);
  kit.changes.weight = [{ value: 1, parts: { bodice: { i: null, d } } }];
  split_edges(kit, "bodice", ([, , z]) => z[0] > 0.7 && z[1] > 0.7);
  assert.ok(bodice.count > 23 * ROUND * 2);
  assert.equal(kit.changes.weight[0].parts.bodice.d.length, bodice.count * 3);
  assert.ok(
    kit.changes.weight[0].parts.bodice.d.every(
      (x) => Math.abs(x - 0.01) < 1e-6,
    ),
  );
  const edges = new Map();
  for (let f = 0; f < bodice.index.length; f += 3)
    for (let k = 0; k < 3; k++) {
      const a = bodice.source[bodice.index[f + k]],
        b = bodice.source[bodice.index[f + ((k + 1) % 3)]],
        key = Math.min(a, b) + " " + Math.max(a, b);
      edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1));
    }
  assert.ok([...edges.values()].every((n) => n === 0));
});

test("a kit without a sash is left alone", () => {
  const kit = { parts: { body: {} }, changes: {} };
  assert.equal(prepare_sash(kit), kit);
  assert.deepEqual(tie_sash(kit, {}, {}), {});
});
