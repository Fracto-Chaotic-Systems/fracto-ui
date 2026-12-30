import assert from "node:assert/strict";
import test from "node:test";
import {
  chance_of,
  drape,
  gather,
  hang,
  heaped,
  rise,
} from "../src/pages/games/population/KitFolds.js";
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
    bodice: tube(0.13, 0.68, 0.96, 29, 1),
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
  tie_sash(kit, parts, "W5-F2a");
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
  tie_sash(kit, parts, "W5-F2a");
  const spread = (list) => Math.max(...list) - Math.min(...list),
    was = spread(radii(kit.parts.bodice.position, 0.74, 0.745));
  assert.ok(spread(radii(parts.bodice, 0.74, 0.745)) > was + 0.003);
  assert.deepEqual(
    radii(parts.bodice, 0.925, 0.95),
    radii(kit.parts.bodice.position, 0.925, 0.95),
  );
});

const waist = { slack: () => 0.012, radius: 0.13 };

test("every second or third fold is a long wave, fed by those between", () => {
  for (const id of ["W5-F2a", "W9-I1", "W15-N4a"]) {
    const folds = gather(chance_of(id), waist),
      waves = folds.flatMap((fold, i) => (fold.size === "large" ? [i] : []));
    assert.ok(waves.length >= 6);
    for (let i = 1; i < waves.length; i++)
      assert.ok([2, 3].includes(waves[i] - waves[i - 1]));
    const longest = Math.max(
      ...folds.filter((f) => f.size !== "large").map((f) => f.long),
    );
    for (const i of waves) assert.ok(folds[i].long > longest);
    const fed = folds.filter((f) => f.size !== "large" && f.feeds);
    assert.ok(fed.length > waves.length);
    // far from the sash only the waves are left
    const [{ a }] = folds.filter((f) => f.size === "small");
    assert.ok(rise(folds, folds[waves[0]].a, 0.05, 0.13)[0] !== 0);
    assert.equal(
      rise(
        folds.filter((f) => f.size !== "large"),
        a,
        0.08,
        0.13,
      )[0],
      0,
    );
  }
});

test("folds are a docent's own: by how the sash was tied, and by the shape", () => {
  const at = (id, slack = 0.012) =>
    gather(chance_of(id), { ...waist, slack: () => slack });
  assert.deepEqual(at("W5-F2a"), at("W5-F2a"));
  assert.notDeepEqual(at("W5-F2a"), at("W5-F2b"));
  assert.notDeepEqual(at("W5-F2a"), at("W5-F2a", 0.02));
  const seen = new Set();
  for (let w = 1; w <= 200; w++) seen.add(at(`W${w}-N1a`)[0].a.toFixed(6));
  assert.equal(seen.size, 200);
});

test("the skirt hangs from the gathers in fewer loose folds, each docent's own", () => {
  const of = (id) => {
    const folds = gather(chance_of(`${id} skirt`), { ...waist, uneven: 1 });
    return { folds, loose: drape(chance_of(`${id} hem`), folds) };
  };
  assert.deepEqual(of("W5-F2a"), of("W5-F2a"));
  assert.notDeepEqual(of("W5-F2a").loose, of("W5-F2b").loose);
  for (const id of ["W5-F2a", "W9-I1", "W15-N4a"]) {
    const { folds, loose } = of(id),
      waves = folds.filter((f) => f.size === "large").map((f) => f.a),
      hem = loose.filter((f) => f.ends === Infinity),
      turn = 2 * Math.PI,
      grown = hem.filter((f) =>
        waves.some((a) => {
          const d = f.from - a;
          return Math.abs(d - turn * Math.round(d / turn)) < 1e-9;
        }),
      );
    assert.ok(hem.length >= 10 && hem.length <= 13);
    assert.ok(hem.length < folds.length, "fewer than at the sash");
    assert.ok(grown.length > hem.length / 3, "many grow out of a wave");
    const gaps = hem.slice(1).map((f, i) => f.to - hem[i].to);
    assert.ok(Math.max(...gaps) > 1.4 * Math.min(...gaps), "not evenly spaced");
    const at_hem = Array.from({ length: 360 }, (_, i) =>
      hang(loose, (i * turn) / 360, 1, 0.17)[0],
    );
    assert.ok(Math.max(...at_hem) > 0.012);
    assert.ok(Math.min(...at_hem) >= -0.005, "there are legs behind it");
  }
});

test("a wave at the sash is the beginning of a fold of the skirt, and only grows", () => {
  for (const id of ["W5-F2a", "W9-I1", "W15-N4a"]) {
    const folds = gather(chance_of(`${id} skirt`), { ...waist, uneven: 1 }),
      loose = drape(chance_of(`${id} hem`), folds),
      waves = folds.filter((f) => f.size === "large");
    for (const wave of waves)
      assert.equal(loose.filter((f) => f.start === wave).length, 1);
    for (const fold of loose.filter((f) => f.start && f.ends === Infinity)) {
      const height = (t) =>
        hang(
          [{ ...fold, bend: 0 }],
          fold.from + (fold.to - fold.from) * t * t * (3 - 2 * t),
          t,
          0.15,
        )[0];
      let last = height(0);
      assert.ok(last > 0.002, "it is there at the sash already");
      const down = fold.high < fold.start.high ? -1 : 1;
      for (let t = 0.15; t <= 1; t += 0.05) {
        const now = height(t);
        if (t > 0.16) assert.ok((now - last) * down > -1e-6, "no dent");
        last = now;
      }
    }
  }
});

test("the skirt goes in one line from the sash to the hem", () => {
  const kit = dressed(),
    { position } = kit.parts.skirt;
  // hips that jut out right under the sash
  for (let i = 0; i < position.length; i += 3) {
    const z = position[i + 2],
      out = 1 + 0.35 * Math.exp(-(((z - 0.63) / 0.03) ** 2));
    position[i] *= out;
    position[i + 1] *= out;
  }
  prepare_sash(kit);
  const parts = shape(kit);
  tie_sash(kit, parts, "W5-F2a");
  const mean = (list) => list.reduce((s, x) => s + x, 0) / list.length,
    rows = [0.65, 0.61, 0.57, 0.53, 0.49].map((z) =>
      mean(radii(parts.skirt, z - 0.012, z + 0.012)),
    );
  for (let i = 1; i < rows.length; i++)
    assert.ok(Math.abs(rows[i] - rows[i - 1]) < 0.02, "no ledge");
});

test("folds that meet do not stack up", () => {
  assert.ok(heaped(0.1, 0.02) <= 0.02);
  assert.ok(Math.abs(heaped(0.002, 0.02) - 0.002) < 1e-4);
  assert.equal(heaped(-0.004, 0.02), -0.004);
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
  assert.ok(bodice.count > 29 * ROUND * 2);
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
  assert.deepEqual(tie_sash(kit, {}, "W5-F2a"), {});
});
