import assert from "node:assert/strict";
import test from "node:test";
import { smooth } from "../src/pages/games/pose/HandMotion.js";
import { REST } from "../src/pages/games/pose/HandPose.js";
import {
  BLANK_POSE,
  LEAD,
  WAYS,
  prepare_sign,
  spots_of,
  with_hand,
  wrist_for,
} from "../src/pages/games/pose/SignPose.js";
import {
  cloth_of,
  fingertip,
  moves_of,
  surface_of,
  touches_of,
} from "../src/pages/games/population/KitTouch.js";
import { chain } from "../src/pages/games/population/KitMovement.js";
import { plain_body } from "./support/plain_body.js";

/** A docent whose clothes are a flat wall before its chest, its skin 2 cm behind them. */
function clothed(size = 1) {
  const body = plain_body(size),
    at = [],
    skin = [];
  for (let x = -0.16; x <= 0.16; x += 0.005)
    for (let z = 0.6; z <= 1; z += 0.005) {
      at.push(x * size, -0.1 * size, z * size);
      skin.push(x * size, -0.08 * size, z * size);
    }
  const count = at.length / 3,
    chest = body.joint.spine_03;
  body.cloth = {
    at: Float32Array.from(at),
    normals: Float32Array.from({ length: count * 3 }, (_, i) =>
      i % 3 === 1 ? -1 : 0,
    ),
    joints: Uint8Array.from({ length: count * 4 }, (_, i) =>
      i % 4 ? 0 : chest,
    ),
    weights: Uint8Array.from({ length: count * 4 }, (_, i) =>
      i % 4 ? 0 : 255,
    ),
    skin: Float32Array.from(skin),
  };
  return body;
}
function signed(size, hand) {
  const body = clothed(size),
    base = {
      turns: body.rest_turn.map((q) => [...q]),
      places: body.rest_place,
      values: {},
      holds: [],
    },
    pose = with_hand(BLANK_POSE, 0, "r", {
      near: "heart",
      arm: [14, 0, 2.5],
      wrist: wrist_for(WAYS.inward, WAYS.self),
      ...hand,
    }),
    shape = pose.positions[0].r.shape;
  return {
    body,
    sign: prepare_sign(body, base, pose, {
      shapes: { flat: REST, [shape]: REST },
      spots: spots_of(body, [body.cloth.at]),
      face: [],
    }),
  };
}
const gap = ({ body }, now) => {
  const move = moves_of(body, now),
    { tip, wide } = fingertip(body, "r", "index", move);
  return surface_of(body, move).near(tip).far - wide;
};

test("a finger that is to touch presses the clothes a little, on docents of every size, and the arm stays", () => {
  for (const size of [0.9, 1, 1.15]) {
    const plain = signed(size, {}),
      touching = signed(size, { touch: "index" }),
      [a, b] = [plain.sign.still(0), touching.sign.still(0)],
      wrist = ({ body }, now) =>
        chain(body, now.turns, now.places, body.joint.hand_r).p;
    const deep = -gap(touching, b);
    assert.ok(deep > 0.0015 && deep < 0.0085, `${size}: ${deep}`);
    wrist(plain, a).forEach((x, k) =>
      assert.ok(Math.abs(x - wrist(touching, b)[k]) < 1e-9),
    );
    assert.ok(touches_of(touching.body, b).some((each) => each.deep > 0.001));
  }
});

test("cloth gives way only to hands that sign, and comes back as they go", () => {
  const { body, sign } = signed(1, { touch: "index" }),
    deepest = (now) =>
      touches_of(body, now).reduce((most, { deep }) => Math.max(most, deep), 0);
  const now = sign.still(0);
  assert.ok(deepest(now) > 0);
  assert.equal(deepest({ ...now, signs: undefined }), 0);
  assert.equal(deepest(sign.play(0)), 0);
  assert.equal(deepest(sign.play(sign.long)), 0);
  let last = 0;
  for (let t = 0; t <= sign.long; t += 1 / 120) {
    const here = deepest(sign.play(t));
    assert.ok(Math.abs(here - last) < 0.003, `a jump at ${t}`);
    last = here;
  }
});

test("a point that no triangle uses is no cloth: it has no outside, and would take all of the cloth away", () => {
  const four = (x) =>
      Uint8Array.from({ length: 16 }, (_, i) => (i % 4 ? 0 : x)),
    bodice = Float32Array.from([0, 0, 0, 1, 0, 0, 5, 5, 5, 0, 0, 1]),
    cloth = cloth_of(
      {
        parts: {
          bodice: {
            index: Uint16Array.from([0, 1, 2]),
            source: Uint16Array.from([0, 1, 3]),
            joints: four(7),
            weights: four(255),
          },
        },
      },
      { bodice },
    );
  assert.deepEqual([...cloth.at], [0, 0, 0, 1, 0, 0, 0, 0, 1]);
  assert.deepEqual([...cloth.joints], [7, 0, 0, 0, 7, 0, 0, 0, 7, 0, 0, 0]);
  for (let i = 0; i < 9; i += 3)
    assert.equal(Math.hypot(...cloth.normals.subarray(i, i + 3)), 1);
});

test("hands come up and go down without a jerk", () => {
  const { body, sign } = signed(1, {}),
    at = (t) => {
      const now = sign.play(t);
      return chain(body, now.turns, now.places, body.joint.hand_r).p;
    },
    step = 1 / 200,
    speed = (t) =>
      Math.hypot(...at(t + step).map((x, k) => x - at(t)[k])) / step;
  const fastest = Math.max(
    ...Array.from({ length: 40 }, (_, i) => speed((i / 40) * LEAD)),
  );
  for (const t of [0, LEAD - step, sign.long - LEAD, sign.long - step])
    assert.ok(speed(t) < fastest * 0.02, `${t}: ${speed(t)} of ${fastest}`);
  // neither does the force come at once
  assert.ok(smooth(0.01) / 0.01 ** 2 < 0.2);
  assert.ok(LEAD >= 0.7);
});
