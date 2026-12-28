import assert from "node:assert/strict";
import test from "node:test";
import {
  chain,
  open_movement,
  pose_at,
  rotate,
} from "../src/pages/games/population/KitMovement.js";

const STILL = [0, 0, 0, 1];
/** Two straight legs of a length, with feet; `hips` is how high they are at rest. */
function body_with(hips) {
  const names = ["Root", "pelvis"],
    parent = [-1, 0],
    head = [
      [0, 0, 0],
      [0, 0, hips],
    ];
  for (const [s, x] of [
    ["l", 0.1],
    ["r", -0.1],
  ])
    [
      ["thigh", 0, hips],
      ["foot", 0, 0.08],
      ["ball", -0.127, 0.01],
      ["toe_middle_02", -0.17, 0.02],
    ].forEach(([name, y, z], i) => {
      parent.push(i ? names.length - 1 : 1);
      names.push(`${name}_${s}`);
      head.push([x, y, z]);
    });
  return {
    joint: Object.fromEntries(names.map((name, i) => [name, i])),
    parent,
    head,
    rest: names.map(() => STILL),
    rest_turn: names.map(() => STILL),
    rest_place: head.map((h, i) =>
      parent[i] < 0 ? h : h.map((v, k) => v - head[parent[i]][k]),
    ),
    reach: names.map((name) => (name === "pelvis" ? hips / 0.6 : 1)),
  };
}
const pack = (list, scale) =>
  Buffer.from(Int16Array.from(list, (x) => Math.round(x * scale)).buffer);
/** A leg swung ahead and one swung back, the hips where they were. */
const stride = (high) => {
  const swung = (degrees) => {
    const half = (degrees * Math.PI) / 360;
    return pack([Math.sin(half), 0, 0, Math.cos(half)], 32767).toString(
      "base64",
    );
  };
  return open_movement({
    schema: "fracto-movement/1",
    name: "x",
    fps: 30,
    frames: 1,
    rules: [{ rule: "soles_on_floor", high: [high] }],
    turns: { thigh_l: swung(-25), thigh_r: swung(20) },
    places: {},
    values: {},
  });
};
/** How high the lowest point under heel, ball and toes is. */
const lowest = (body, { turns, places }) =>
  Math.min(
    ...["l", "r"].flatMap((s) =>
      [
        [`foot_${s}`, 0.038],
        [`foot_${s}`, -0.127],
        [`ball_${s}`, -0.188],
      ].map(([name, y]) => {
        const j = body.joint[name],
          at = chain(body, turns, places, j),
          [hx, hy, hz] = body.head[j];
        return at.p[2] + rotate(at.q, [body.head[j][0] - hx, y - hy, -hz])[2];
      }),
    ),
  );

test("whatever the legs are like, the lowest sole is on the floor", () => {
  for (const hips of [0.5, 0.6, 0.72]) {
    const body = body_with(hips),
      pose = pose_at(body, stride(0), 0);
    assert.ok(Math.abs(lowest(body, pose)) < 1e-6, `${lowest(body, pose)}`);
  }
});

test("in the air it is as high as the movement says, in the docent's own size", () => {
  const body = body_with(0.72);
  assert.ok(
    Math.abs(lowest(body, pose_at(body, stride(0.02), 0)) - 0.024) < 1e-6,
  );
});

test("a body without feet is left as it is", () => {
  const body = {
      joint: { Root: 0, pelvis: 1 },
      parent: [-1, 0],
      head: [
        [0, 0, 0],
        [0, 0, 0.6],
      ],
      rest: [STILL, STILL],
      rest_turn: [STILL, STILL],
      rest_place: [
        [0, 0, 0],
        [0, 0, 0.6],
      ],
      reach: [1, 1],
    },
    { places } = pose_at(body, stride(0), 0);
  assert.deepEqual(places[1], [0, 0, 0.6]);
});
