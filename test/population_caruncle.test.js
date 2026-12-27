import assert from "node:assert/strict";
import test from "node:test";
import {
  CARUNCLES,
  TUCKS,
  caruncle_surface,
} from "../src/pages/games/population/KitCaruncle.js";

import { half_of, is_half } from "../src/pages/games/population/KitLids.js";

// two eyes, balls of 30 mm; the lines of the lashes meet at the corners, on the lids
const BALL = 0.03,
  APART = 0.05;
const edge = (side, height) =>
  Array.from({ length: 9 }, (_, i) => {
    const a = (-0.8 + 0.2 * i) * side, // from the nose outward
      up = height * Math.sin((Math.PI * i) / 8);
    const v = [Math.sin(a), -Math.cos(a), up],
      l = Math.hypot(...v) / (BALL + 0.0008);
    return [v[0] / l + APART * side, v[1] / l, v[2] / l];
  });
const lines = [edge(1, 0.3), edge(1, -0.25), edge(-1, 0.3), edge(-1, -0.25)],
  points = lines.flat(),
  row = (k) => Array.from({ length: 9 }, (_, i) => k * 9 + i);
const eyes = [1, -1].flatMap((side) =>
  Array.from({ length: 400 }, (_, i) => {
    const z = 1 - (2 * (i + 0.5)) / 400,
      a = i * 2.39996,
      r = Math.sqrt(1 - z * z);
    return [
      BALL * r * Math.cos(a) + APART * side,
      BALL * r * Math.sin(a),
      BALL * z,
    ];
  }),
);
const count = points.length,
  still = () => ({ i: null, d: new Float32Array(count * 3) });
const kit = {
  parts: {
    body: {
      count,
      joints: new Uint8Array(count * 4).fill(3),
      weights: new Uint8Array(count * 4).fill(64),
      morphs: { eyeBlinkLeft: still(), eyeBlinkRight: still(), smile: still() },
    },
  },
  joint: { eye_l: 0, eye_r: 1 },
  lash_lines: {
    upper_l: row(0),
    lower_l: row(1),
    upper_r: row(2),
    lower_r: row(3),
  },
};
const genome = { "skin.h": 25, "skin.s": 0.5, "skin.v": 0.7 };
const shape = {
  parts: {
    body: new Float32Array(points.flat()),
    eyes: new Float32Array(eyes.flat()),
  },
  joints: new Float32Array([APART, 0, 0, -APART, 0, 0]),
  gain: new Float32Array(count).fill(1),
  scale: 1,
};
const make = (id = "W3-N1a", faces = true) =>
  caruncle_surface(kit, genome, shape, id, faces);
const vertex = (list, v) => Array.from(list.subarray(v * 3, v * 3 + 3));

test("both eyes have one, in the corner toward the nose, on the ball", () => {
  const out = make(),
    per = out.count / CARUNCLES;
  assert.equal(CARUNCLES, 2);
  for (const [eye, side] of [
    [0, 1],
    [1, -1],
  ]) {
    let high = 0;
    for (let v = eye * per; v < (eye + 1) * per; v++) {
      const [x, y, z] = vertex(out.position, v),
        off = Math.hypot(x - APART * side, y, z) - BALL;
      assert.ok((x - APART * side) * side < 0, "on the nose's side of the eye");
      assert.ok(y < 0, "in front");
      assert.ok(off > -0.001 && off < 0.002, `${off} from the ball`);
      high = Math.max(high, off);
      // lit from outside
      const n = vertex(out.normal, v);
      assert.ok(n[0] * (x - APART * side) + n[1] * y + n[2] * z > 0);
    }
    assert.ok(high > 0.0009, "a round mound that stands out");
  }
});

test("it is pink on every skin", () => {
  const out = make();
  for (let v = 0; v < out.count; v++) {
    const [r, g, b] = vertex(out.color, v);
    assert.ok(r > g * 1.2 && r > b * 1.2);
  }
});

test("it gives way to its own lid only, and no two docents have the same", () => {
  const { moves, count: n, position } = make();
  const names = Object.keys(moves).filter(
    (name) => !is_half(name) && !TUCKS.includes(name),
  );
  assert.deepEqual(names.sort(), ["eyeBlinkLeft", "eyeBlinkRight"]);
  const left = moves.eyeBlinkLeft;
  assert.ok(Math.hypot(...vertex(left, 0)) > 0.004);
  assert.equal(Math.hypot(...vertex(left, n - 1)), 0);
  assert.notDeepEqual(position, make("W3-N1b").position);
  assert.deepEqual(position, make().position);
  assert.deepEqual(make("W3-N1a", false).moves, {});
});

test("the fold is drawn out when the eye turns away from the nose", () => {
  const body = { ...kit.parts.body, morphs: { eyeLookOutLeft: still() } };
  const { moves, count: n } = caruncle_surface(
      { ...kit, parts: { body } },
      genome,
      shape,
      "x",
      true,
    ),
    by = Array.from({ length: n }, (_, v) =>
      Math.hypot(...vertex(moves.eyeLookOutLeft, v)),
    );
  assert.ok(Math.max(...by) > 0.0015);
  assert.ok(by[0] < 1e-6, "what is under the skin stays there");
  assert.ok(
    by.slice(n / 2).every((x) => x === 0),
    "the other eye's too",
  );
});

test("all of it goes in with a ball that turns toward the nose", () => {
  const { moves, position, count: n, tuck } = make();
  assert.equal(tuck(0, 0), 0);
  assert.equal(tuck(0, -0.3), 0); // away from the nose
  assert.equal(tuck(1, 0.4), 1);
  for (const [eye, name] of TUCKS.entries()) {
    const side = eye ? -1 : 1,
      turn = 0.15,
      by = tuck(eye, turn),
      bow = 4 * by * (1 - by);
    assert.ok(by > 0.2 && by < 1);
    for (let v = (eye * n) / 2; v < ((eye + 1) * n) / 2; v++) {
      const rest = vertex(position, v),
        all = vertex(moves[name], v),
        half = vertex(moves[half_of(name)], v),
        now = rest.map((x, k) => x + all[k] * by + half[k] * bow);
      const off = ([x, y, z]) => Math.hypot(x - APART * side, y, z) - BALL,
        angle = ([x, y]) => Math.atan2((x - APART * side) * side, -y);
      // as far as the ball, and still on it
      assert.ok(Math.abs(angle(rest) - angle(now) - turn) < 0.03);
      assert.ok(off(now) > -0.001 && off(now) < 0.002);
      assert.ok(all[0] * side < 0, "toward the nose");
      if (v !== (eye * n) / 2) continue;
      assert.equal(vertex(moves[TUCKS[1 - eye]], v)[0], 0);
    }
  }
});

test("a kit without lash lines has none", () => {
  assert.equal(
    caruncle_surface({ ...kit, lash_lines: undefined }, genome, shape, "x"),
    null,
  );
});
