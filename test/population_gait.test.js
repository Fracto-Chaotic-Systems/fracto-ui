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
const lowest = (body, { turns, places }, sides = ["l", "r"]) =>
  Math.min(
    ...sides.flatMap((s) =>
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

/** Three joints of each leg, as docents have them: hip, knee, ankle. */
function body_with_knees(hips) {
  const body = body_with(hips),
    from = Object.keys(body.joint);
  for (const s of ["l", "r"]) {
    const foot = body.joint[`foot_${s}`],
      calf = from.push(`calf_${s}`) - 1,
      head = [body.head[foot][0], 0, 0.5 * (hips + 0.08)];
    body.joint[`calf_${s}`] = calf;
    body.head.push(head);
    body.parent.push(body.joint[`thigh_${s}`]);
    body.parent[foot] = calf;
    for (const list of [body.rest, body.rest_turn]) list.push(STILL);
    body.reach.push(1);
  }
  body.rest_place = body.head.map((h, i) =>
    body.parent[i] < 0 ? h : h.map((v, k) => v - body.head[body.parent[i]][k]),
  );
  return body;
}

test("on one leg, the free foot comes down to the floor by hip and knee, turned as it was", () => {
  const sin = (degrees) => Math.sin((degrees * Math.PI) / 360),
    cos = (degrees) => Math.cos((degrees * Math.PI) / 360),
    about_x = (degrees) =>
      pack([sin(degrees), 0, 0, cos(degrees)], 32767).toString("base64");
  const on_one_leg = (rules) =>
    open_movement({
      schema: "fracto-movement/1",
      name: "x",
      fps: 30,
      frames: 1,
      rules,
      turns: { thigh_l: about_x(-50), calf_l: about_x(80) },
      places: {},
      values: {},
    });
  const stands = { rule: "soles_on_floor", high: [0], side: "r" };
  for (const hips of [0.5, 0.6, 0.72]) {
    const body = body_with_knees(hips),
      foot = body.joint.foot_l,
      before = pose_at(body, on_one_leg([stands]), 0),
      after = pose_at(
        body,
        on_one_leg([stands, { rule: "foot_on_floor", side: "l" }]),
        0,
      );
    assert.ok(lowest(body, before) > -1e-6);
    const [was, is] = [before, after].map(({ turns, places }) =>
      chain(body, turns, places, foot),
    );
    was.q.forEach((x, k) => assert.ok(Math.abs(x - is.q[k]) < 1e-6));
    assert.ok(is.p[2] < was.p[2] - 0.005, "it was in the air");
    for (const side of ["l", "r"])
      assert.ok(Math.abs(lowest(body, after, [side])) < 1e-6, side);
    assert.deepEqual(after.places[1], before.places[1]);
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
