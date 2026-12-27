import assert from "node:assert/strict";
import test from "node:test";
import { normals_of } from "../src/pages/games/population/KitGenes.js";
import {
  even_line,
  half_of,
  half_way,
  hugged,
  lid_shapes,
  round_lids,
} from "../src/pages/games/population/KitLids.js";
import { wrinkle_places } from "../src/pages/games/population/KitWrinkles.js";

const R = 0.03,
  DEGREE = Math.PI / 180,
  EYES = [0.045, -0.045];
const point = (centre, out, up, r) => [
  centre + Math.sin(out) * r * Math.sign(centre),
  -Math.cos(out) * Math.cos(up) * r,
  Math.cos(out) * Math.sin(up) * r,
];

/** Two eyeballs, each under an upper lid that stands off it and swings out as it shuts. */
function small_kit() {
  const position = [],
    shut = [],
    index = [],
    eyes = [],
    lines = {},
    columns = 13,
    rows = 9;
  EYES.forEach((centre, eye) => {
    const line = [],
      first = position.length / 3;
    for (let c = 0; c < columns; c++)
      for (let row = 0; row < rows; row++) {
        const out = (c - 6) * 5 * DEGREE,
          up = (10 + row * 4) * DEGREE,
          lump = 1.15 + 0.08 * Math.sin(c * 2 + row),
          at = point(centre, out, up, R * lump),
          to = point(
            centre,
            out,
            up - 40 * (1 - row / rows) * DEGREE,
            R * (lump + 0.15),
          ),
          i = first + c * rows + row;
        position.push(...at);
        shut.push(...to.map((x, k) => x - at[k]));
        if (row === 0) line.push(i);
        if (c && row)
          index.push(i, i - 1, i - rows, i - 1, i - rows - 1, i - rows);
      }
    lines[`upper_${"lr"[eye]}`] = line;
    // the lower lid: an uneven line from corner to corner, that stays
    const lower = [];
    for (let c = 1; c < columns - 1; c++) {
      const out = (c - 6) * 5 * DEGREE,
        up = (-14 - 8 * Math.cos(out * 3) + (c % 2) * 2) * DEGREE;
      lower.push(position.length / 3);
      position.push(...point(centre, out, up, R * 1.05));
      shut.push(0, 0, 0);
    }
    lines[`lower_${"lr"[eye]}`] = [line[0], ...lower, line.at(-1)];
    for (let a = 5; a < 70; a += 5)
      for (let b = 0; b < 360; b += 30)
        eyes.push(
          centre + R * Math.sin(a * DEGREE) * Math.cos(b * DEGREE),
          -R * Math.cos(a * DEGREE),
          R * Math.sin(a * DEGREE) * Math.sin(b * DEGREE),
        );
  });
  const count = position.length / 3,
    one = (side) => ({
      d: Float32Array.from(shut, (x, k) =>
        k < shut.length / 2 === (side === "Left") ? x : 0,
      ),
    });
  const kit = {
    joint: { eye_l: 0, eye_r: 1 },
    lash_lines: lines,
    parts: {
      body: {
        count,
        index,
        source: Array.from({ length: count }, (_, i) => i),
        morphs: { eyeBlinkLeft: one("Left"), eyeBlinkRight: one("Right") },
      },
    },
  };
  const body = Float32Array.from(position),
    joints = Float32Array.from([EYES[0], 0, 0, EYES[1], 0, 0]),
    lids = round_lids(kit, body, Float32Array.from(eyes), joints),
    shape = {
      parts: { body, eyes: Float32Array.from(eyes) },
      joints,
      gain: new Float32Array(count).fill(1),
      scale: 1,
      lids,
    };
  return { kit, shape };
}

test("a lid's skin lies just off the ball, whatever it stood off before", () => {
  assert.equal(hugged(0.9, 1), 0.9);
  let last = 1;
  for (let r = 1.02; r < 1.6; r += 0.02) {
    const now = hugged(r, 1);
    assert.ok(now > last && now < 1.1);
    assert.equal(hugged(r, 0), r);
    last = now;
  }
});

test("lids keep to the ball while they shut, on both eyes", () => {
  const { kit, shape } = small_kit(),
    { body } = shape.parts,
    { index, source } = kit.parts.body;
  const { moves } = lid_shapes(kit, shape, normals_of(body, index, source));
  for (const [name, centre] of [
    ["eyeBlinkLeft", EYES[0]],
    ["eyeBlinkRight", EYES[1]],
  ])
    for (const by of [0, 0.16, 0.5, 0.8, 1])
      for (const i of kit.lash_lines[
        name.endsWith("Left") ? "upper_l" : "upper_r"
      ]) {
        const at = [0, 1, 2].map(
            (c) =>
              body[i * 3 + c] +
              by * moves[name][i * 3 + c] +
              half_way(by) * moves[half_of(name)][i * 3 + c],
          ),
          r = Math.hypot(at[0] - centre, at[1], at[2]) / R;
        assert.ok(r > 1.03 && r < 1.13, `${name} at ${by}: ${r}`);
      }
});

test("wrinkles come with age, and each docent has its own", () => {
  const places = {
      at: new Float32Array(2),
      near: new Float32Array(1),
      fold: new Float32Array(1),
      lift: new Float32Array(1),
    },
    of = (age, id) =>
      wrinkle_places({ source: [0], count: 1 }, places, { age }, id, 1)
        .wrinkle[3];
  assert.equal(of(0.5, "a") % 1, 0);
  assert.ok(of(0.7, "a") % 1 < of(0.86, "a") % 1);
  assert.notEqual(Math.floor(of(0.86, "a")), Math.floor(of(0.86, "b")));
});

test("the edges of shut lids meet on one even arc, the upper over the lower", () => {
  const cubic = (x) => 1 + x - 2 * x ** 2 + 0.5 * x ** 3,
    line = even_line([-1, -0.4, 0.1, 0.5, 1].map((x) => [x, cubic(x), 1]));
  for (const x of [-0.7, 0, 0.8])
    assert.ok(Math.abs(line(x) - cubic(x)) < 1e-9);

  const { kit, shape } = small_kit(),
    { body } = shape.parts,
    { index, source } = kit.parts.body,
    { moves } = lid_shapes(kit, shape, normals_of(body, index, source));
  for (const [side, name, centre] of [
    ["l", "eyeBlinkLeft", EYES[0]],
    ["r", "eyeBlinkRight", EYES[1]],
  ]) {
    const heights = (of) =>
      kit.lash_lines[`${of}_${side}`].map((i) => {
        const at = [0, 1, 2].map(
          (c) => body[i * 3 + c] + moves[name][i * 3 + c],
        );
        return at[2] / Math.hypot(at[0] - centre, at[1], at[2]);
      });
    const upper = heights("upper"),
      lower = heights("lower");
    for (let c = 2; c < upper.length - 2; c++) {
      const over = lower[c] - upper[c];
      assert.ok(over > 0 && over < 0.03, `${name} ${c}: ${over}`);
      // no waves: it bends one way only, but for the corners where the lids part
      if (c < 3 || c > upper.length - 4) continue;
      assert.ok(upper[c - 1] + upper[c + 1] - 2 * upper[c] > -0.004);
    }
  }
});
