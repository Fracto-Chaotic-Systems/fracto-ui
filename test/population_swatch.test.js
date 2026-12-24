import assert from "node:assert/strict";
import test from "node:test";
import {
  RIBBON_ROWS,
  SWATCH_VALUES,
  pose_swatch,
  swatch_row,
} from "../src/pages/games/population/KitSwatch.js";
import { HAIR_POINTS } from "../src/pages/games/population/KitMath.js";

const CENTRE = [0, 0, 1.1],
  RADIUS = 0.15,
  WIDE = 0.0125;
const from = (p) => p.map((x, k) => x - CENTRE[k]);
const far = (a, b) => Math.hypot(...a.map((x, k) => x - b[k]));

/** A round head with ears, and a ribbon at the front, a little to its left. */
function head(length = 0.27) {
  const p = [];
  for (let a = 0; a < 48; a++)
    for (let e = -11; e <= 12; e++) {
      const x = (a / 24) * Math.PI,
        y = (e / 24) * Math.PI;
      p.push([
        RADIUS * Math.sin(x) * Math.cos(y),
        -RADIUS * Math.cos(x) * Math.cos(y),
        CENTRE[2] + RADIUS * Math.sin(y),
      ]);
    }
  const settle = (q, layer) => {
    const v = from(q),
      l = Math.hypot(...v),
      n = v.map((x) => x / l);
    if (l < RADIUS + layer)
      n.forEach((x, k) => (q[k] = CENTRE[k] + x * (RADIUS + layer)));
    return n;
  };
  const points = new Float32Array(RIBBON_ROWS * HAIR_POINTS * 3),
    normals = new Float32Array(points.length);
  for (let row = 0; row < RIBBON_ROWS; row++)
    for (let s = 0; s < HAIR_POINTS; s++) {
      // swept back over the crown
      const a = 0.9 + (s / (HAIR_POINTS - 1)) * (length / RADIUS);
      points.set(
        [
          0.03,
          -Math.cos(a) * RADIUS * 1.03,
          CENTRE[2] + Math.sin(a) * RADIUS * 1.03,
        ],
        (row * HAIR_POINTS + s) * 3,
      );
    }
  const ears = [1, -1].map((x) => ({
    c: [x * 0.15, 0.01, 1.08],
    r: [0.01, 0.02, 0.03],
  }));
  const body = {
    centre: CENTRE,
    radius: RADIUS,
    surface: { p },
    settle,
    ears,
    brow_z: 1.2,
  };
  const swatch = {
    first: 0,
    count: RIBBON_ROWS,
    body,
    normal: [0, -0.6, 0.8],
    line: [0, 0.8, 0.6],
    wide: WIDE,
    layer: 0.02,
  };
  return { swatch, points, normals };
}
const at = (points, row, s) => {
  const i = (row * HAIR_POINTS + s) * 3;
  return [...points.slice(i, i + 3)];
};
const middle = (points) =>
  Array.from({ length: HAIR_POINTS }, (_, s) =>
    at(points, (RIBBON_ROWS - 1) / 2, s),
  );
const long = (line) =>
  line.slice(1).reduce((sum, p, i) => sum + far(p, line[i]), 0);
const posed = (values, seconds = 0) => {
  const h = head();
  pose_swatch(h.swatch, h.points, h.normals, values, seconds);
  assert.ok([...h.points, ...h.normals].every(Number.isFinite));
  return h.points;
};

test("the swatch is a ribbon: one row at the root, front to back, as wide as its gene", () => {
  for (const values of [
    {},
    { swatchUp: 1 },
    { swatchWipe: 0.4 },
    { swatchDrape: 1 },
  ]) {
    const points = posed(values, 3);
    const a = at(points, 0, 0),
      b = at(points, RIBBON_ROWS - 1, 0);
    assert.ok(Math.abs(far(a, b) - WIDE) < 1e-6);
    assert.ok(
      Math.abs(b[0] - a[0]) < 1e-6 && b[1] - a[1] > 0.009,
      "front to back",
    );
    for (let s = 0; s < HAIR_POINTS; s++) {
      const wide = far(at(points, 0, s), at(points, RIBBON_ROWS - 1, s));
      assert.ok(
        wide <= WIDE + 1e-6 && wide > WIDE * 0.5,
        "never a block, never a thread",
      );
    }
  }
});

test("it points where it is told, from its own root and at its own length", () => {
  const was = long(middle(head().points));
  for (const [name, axis, sign] of [
    ["swatchLeft", 0, 1],
    ["swatchRight", 0, -1],
    ["swatchAhead", 1, -1],
    ["swatchUp", 2, 1],
  ]) {
    const line = middle(posed({ [name]: 1 }, 1.2));
    assert.ok(far(line[0], at(head().points, 0, 0)) < 1e-6, "the root stays");
    assert.ok(
      Math.abs(long(line) / was - 1) < 0.02,
      `${name} keeps its length`,
    );
    assert.ok((line.at(-1)[axis] - line[0][axis]) * sign > 0.1, name);
  }
});

test("it is alive between movements, and the same moment always looks the same", () => {
  const tip = (t) => middle(posed({}, t)).at(-1);
  assert.deepEqual(tip(2), tip(2));
  assert.ok(far(tip(0), tip(1)) > 0.01, "it has moved");
  assert.ok(far(tip(1), tip(1 + 1 / 60)) < 0.006, "without a jump");
});

test("a wipe crosses the brow from side to side and ends where it began", () => {
  const rest = posed({});
  for (const swatchWipe of [0, 1])
    posed({ swatchWipe }).forEach((x, i) =>
      assert.ok(Math.abs(x - rest[i]) < 1e-4),
    );
  const tips = [0.24, 0.46, 0.7].map((w) =>
    middle(posed({ swatchWipe: w })).at(-1),
  );
  assert.ok(tips[0][0] > 0.03 && tips[2][0] < -0.01, "from side to side");
  for (const p of tips) {
    assert.ok(p[2] < 1.2 && p[1] < 0, "down on the brow");
    assert.ok(Math.hypot(...from(p)) > RADIUS, "outside the head");
  }
});

test("in shyness it lies over the ear on its own side", () => {
  const line = middle(posed({ swatchDrape: 1 }));
  assert.ok(line.some((p) => far(p, [0.16, 0, 1.12]) < 0.045));
  assert.ok(line.at(-1)[0] > 0.1);
  assert.ok(SWATCH_VALUES.includes("swatchDrape"));
});

test("a placement finds hair wherever the hairline is", () => {
  const roots = [];
  for (let a = 0; a < 36; a++)
    for (let e = 4; e <= 9; e++) {
      const x = (a / 18) * Math.PI,
        y = (e / 18) * Math.PI;
      roots.push([
        Math.sin(x) * Math.cos(y),
        -Math.cos(x) * Math.cos(y),
        Math.sin(y),
      ]);
    }
  const skin = (p) => {
    const l = Math.hypot(...p),
      n = p.map((x) => x / l);
    return { p: n, n };
  };
  const { root, line, normal } = swatch_row(
    { turn: 0, rise: 0 },
    0,
    [0, 0, 0],
    roots,
    skin,
  );
  assert.ok(root[1] < 0 && Math.abs(root[0]) < 0.1, "at the front");
  assert.ok(root[2] >= Math.sin((4 / 18) * Math.PI) - 1e-6, "where hair grows");
  assert.ok(
    line[1] > 0 && Math.abs(line[0]) < 0.05,
    "the row runs front to back",
  );
  assert.ok(
    Math.abs(line.reduce((sum, x, k) => sum + x * normal[k], 0)) < 1e-9,
  );
});
