import assert from "node:assert/strict";
import test from "node:test";
import {
  AHEAD,
  REACH,
  gaze_at,
} from "../src/pages/games/population/KitGaze.js";
import {
  chain,
  multiply,
  open_movement,
  pose_at,
  rotate,
} from "../src/pages/games/population/KitMovement.js";

const REST = [0, 0, 1, 0]; // as the kit has its eyes: half a turn about the upright
const unit = (v) => v.map((x) => x / Math.hypot(...v));
/** A body of two eyes, not set quite straight, as the docents' are not. */
const body_with = (sight = [0.03, -1, 0.05]) => ({
  joint: { eye_l: 0, eye_r: 1 },
  parent: [-1, -1],
  rest: [REST, REST],
  rest_turn: [REST, REST],
  head: [
    [0.05, -0.14, 1.1],
    [-0.05, -0.14, 1.1],
  ],
  rest_place: [
    [0.05, -0.14, 1.1],
    [-0.05, -0.14, 1.1],
  ],
  reach: [1, 1],
  sight: [unit(sight), unit([-sight[0], sight[1], sight[2]])],
  nose: [0, -0.21, 1.06],
});
const movement = (rule, frames = 1) =>
  open_movement({
    schema: "fracto-movement/1",
    name: "x",
    fps: 30,
    frames,
    rules: rule ? [{ rule: "eyes_on", ...rule }] : [],
    turns: {},
    places: {},
    values: {},
  });
/** Where the eyes of a pose look, in space. */
const sights = (body, { turns }) =>
  [0, 1].map((i) => {
    // the bone's turn, taken from its rest, carries the sight along
    const [x, y, z, w] = REST;
    return rotate(multiply(turns[i], [-x, -y, -z, w]), body.sight[i]);
  });
/** How far a line of sight passes a point. */
const miss = (from, way, point) => {
  const v = point.map((x, k) => x - from[k]),
    d = v.reduce((sum, x, k) => sum + x * way[k], 0);
  return Math.hypot(...v.map((x, k) => x - way[k] * d));
};
const target = (body, left, up, distance) => {
  const level = Math.asin(body.sight[0][2]),
    [a, b] = [(left * Math.PI) / 180, (up * Math.PI) / 180 + level];
  return [
    Math.sin(a) * Math.cos(b) * distance,
    -0.14 - Math.cos(a) * Math.cos(b) * distance,
    1.1 + Math.sin(b) * distance,
  ];
};

test("both eyes look at the same thing, wherever and how far it is", () => {
  const body = body_with();
  for (const distance of [0.4, 1, 5])
    for (const [left, up] of [
      [0, 0],
      [15, 0],
      [-15, 0],
      [0, 14],
      [0, -18],
      [-10, 8],
    ]) {
      const pose = pose_at(body, movement({ path: [[left, up]], distance }), 0);
      sights(body, pose).forEach((way, i) =>
        assert.ok(
          miss(body.head[i], way, target(body, left, up, distance)) <
            distance * 0.004,
          `${left} ${up} ${distance}`,
        ),
      );
    }
});

test("the nearer it is, the more the eyes turn in", () => {
  const body = body_with();
  const apart = (distance) => {
    const [l, r] = gaze_at(body, 0, 0, distance);
    return r.left - l.left;
  };
  assert.ok(apart(0.3) > apart(1) && apart(1) > apart(5) && apart(5) > 0);
  assert.ok(Math.abs(apart(5) - 1.15) < 0.05); // degrees, for eyes 10 cm apart
});

test("eyes on the nose are crossed evenly, as far as they can be", () => {
  const body = body_with(),
    [l, r] = gaze_at(body, 0, 0, AHEAD, 1);
  assert.ok(Math.abs(l.left + REACH.in) < 1e-6);
  assert.ok(Math.abs(l.left + r.left) < 1e-6 && Math.abs(l.up - r.up) < 1e-6);
  assert.ok(l.up < 0);
  const { values } = pose_at(body, movement({ near: [1] }), 0);
  assert.ok(values.eyeLookInLeft > 0.9 && values.eyeLookInRight > 0.9);
  assert.equal(values.eyeLookOutLeft, 0);
});

test("something before the nose is seen by both eyes where it is", () => {
  const body = body_with(),
    pose = pose_at(body, movement({ near: [1], before: 0.1 }), 0);
  sights(body, pose).forEach((way, i) =>
    assert.ok(miss(body.head[i], way, [0, -0.31, 1.06]) < 0.001),
  );
});

test("without a word about the eyes, they are on something ahead", () => {
  const body = body_with([0.06, -1, 0.02]); // set apart
  const pose = pose_at(body, movement(null), 0),
    [l, r] = sights(body, pose);
  assert.ok(l[0] < 0 && r[0] > 0); // now they meet
  assert.deepEqual(pose.values, {});
});

test("on the way to a spot the head bows and the eyes find it, as far as both can", () => {
  const STILL = [0, 0, 0, 1],
    eyes = body_with(),
    with_head = (lean = 0) => ({
      ...eyes,
      joint: { neck_01: 0, head: 1, eye_l: 2, eye_r: 3 },
      parent: [-1, 0, 1, 1],
      rest: [STILL, STILL, REST, REST],
      // the pose may hold the head back already
      rest_turn: [
        [Math.sin(lean / 2), 0, 0, Math.cos(lean / 2)],
        STILL,
        REST,
        REST,
      ],
      head: [[0, 0, 0.95], [0, 0, 1], ...eyes.head],
      rest_place: [
        [0, 0, 0.95],
        [0, 0, 0.05],
        [0.05, -0.14, 0.1],
        [-0.05, -0.14, 0.1],
      ],
      reach: [1, 1, 1, 1],
    });
  const at = (point, much, body = with_head()) => {
    const doc = open_movement({
        schema: "fracto-movement/1",
        name: "x",
        fps: 30,
        frames: 1,
        rules: [{ rule: "look_at", point, bow: 24, much: [much] }],
        turns: {},
        places: {},
        values: {},
      }),
      pose = pose_at(body, doc, 0),
      { p, q } = chain(body, pose.turns, pose.places, 1),
      ahead = rotate(q, [0, -1, 0]);
    return {
      body,
      pose,
      bowed: (-Math.asin(ahead[2]) * 180) / Math.PI,
      ways: [2, 3].map((j) => {
        const eye = chain(body, pose.turns, pose.places, j),
          [x, y, z, w] = REST;
        return {
          from: eye.p,
          way: rotate(multiply(eye.q, [-x, -y, -z, w]), body.sight[j - 2]),
        };
      }),
      p,
    };
  };
  // within reach: both eyes are on it, and the head has done its part
  const near = at([0, -1.4, 0.2], 1);
  assert.ok(near.bowed > 15 && near.bowed <= 24.001);
  for (const { from, way } of near.ways)
    assert.ok(miss(from, way, [0, -1.4, 0.2]) < 0.09);
  // at its feet, and behind it: as far down as it can, and straight ahead
  for (const y of [-0.3, 0, 0.3]) {
    const { bowed, ways, pose } = at([0, y, 0], 1);
    assert.ok(Math.abs(bowed - 24) < 0.01);
    assert.ok(ways.every(({ way }) => Math.abs(way[0]) < 0.1 && way[1] < 0));
    assert.ok(pose.values.eyeLookDownLeft > 0.99);
  }
  // however the pose holds the head
  assert.ok(Math.abs(at([0, -0.3, 0], 1, with_head(-0.3)).bowed - 24) < 0.01);
  assert.ok(Math.abs(at([0, -0.3, 0], 0).bowed) < 1e-9);
  const half = at([0, -0.3, 0], 0.5).bowed;
  assert.ok(half > 8 && half < 16);
});
