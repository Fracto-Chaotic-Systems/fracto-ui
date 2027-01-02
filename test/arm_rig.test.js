import assert from "node:assert/strict";
import test from "node:test";
import {
  ARM_JOINTS,
  arm_of,
  circle_of_arm,
  circle_of_numbers,
  circles_of,
  pulled_elbow,
  strain_of,
} from "../src/pages/games/pose/ArmRig.js";
import { REST } from "../src/pages/games/pose/HandPose.js";
import {
  BLANK_POSE,
  WAYS,
  add_sign_position,
  everywhere,
  prepare_sign,
  spots_of,
  with_body,
  with_hand,
  with_left,
  wrist_for,
} from "../src/pages/games/pose/SignPose.js";
import { plain_body } from "./support/plain_body.js";

const SIZE = 1.2;
const body = plain_body(SIZE);
const base = {
  turns: body.rest_turn.map((q) => [...q]),
  places: body.rest_place,
  values: {},
  holds: [],
};
const wall = Float32Array.from(
  Array.from({ length: 400 }, (_, i) => [
    (((i % 5) - 2) * 0.01 + 0.0001) * SIZE,
    -0.1 * SIZE,
    (0.6 + (i / 400) * 0.7) * SIZE,
  ]).flat(),
);
const spots = spots_of(body, [wall]);
/** The arm of one side as a hand kept like this has it. */
function arm_with(hand, side = "r") {
  let pose = with_left(BLANK_POSE, side === "l" ? "own" : "none");
  pose = with_hand(pose, 0, side, hand);
  const kept = pose.positions[0][side],
    sign = prepare_sign(body, base, pose, {
      shapes: { flat: REST, [kept.shape]: REST },
      spots,
      face: [],
    });
  return { kept, arm: arm_of(body, sign.still(1), side, kept.wrist) };
}
const HAND = {
  near: "free",
  arm: [6, -6, 14],
  wrist: wrist_for(WAYS.reader, WAYS.up),
};
const apart = (a, b) => Math.hypot(...a.map((x, k) => x - b[k]));

for (const side of ["r", "l"])
  test(`a joint of the ${side === "r" ? "right" : "left"} arm turns, and what is kept of the hand brings the arm there`, () => {
    const { kept, arm } = arm_with(HAND, side);
    let turned = 0;
    for (const joint of ["shoulder", "elbow", "wrist"])
      circles_of(joint, arm, kept).forEach(({ axis, mark }) => {
        assert.ok(
          Math.abs(axis.reduce((s, x, k) => s + x * mark[k], 0)) < 1e-6,
        );
        const circle = circle_of_arm(body, arm, kept, joint, axis);
        for (const degrees of circle.range.map((x) => x / 2)) {
          if (!degrees) continue;
          turned += 1;
          const after = arm_with({ ...kept, ...circle.at(degrees) }, side).arm;
          // what lies between the body and the joint stays; an upper arm keeps its length
          assert.ok(apart(after.shoulder, arm.shoulder) < 1e-6);
          if (joint !== "shoulder")
            assert.ok(apart(after.elbow, arm.elbow) < 1e-3, joint);
          if (joint === "wrist")
            assert.ok(apart(after.wrist, arm.wrist) < 1e-3, joint);
          assert.ok(strain_of(after) <= strain_of(arm) + 1, joint);
        }
      });
    assert.ok(turned >= 8, `${turned}`);
  });

test("no circle lets a joint go farther than it can", () => {
  const { kept, arm } = arm_with(HAND);
  assert.equal(strain_of(arm), 0);
  for (const joint of ["shoulder", "elbow", "wrist"])
    for (const { axis } of circles_of(joint, arm, kept)) {
      const circle = circle_of_arm(body, arm, kept, joint, axis);
      assert.ok(circle.range[0] <= 0 && circle.range[1] >= 0);
      assert.ok(circle.range[1] - circle.range[0] < 300, joint);
      // pulled on, it stays at its end
      assert.deepEqual(circle.at(400), circle.at(circle.range[1]));
      assert.ok(
        strain_of(arm_with({ ...kept, ...circle.at(400) }).arm) < 1.5,
        joint,
      );
    }
  assert.deepEqual(ARM_JOINTS, ["collar", "shoulder", "elbow", "wrist"]);
});

test("a pulled elbow comes toward the pointer, and the hand stays", () => {
  const { kept, arm } = arm_with(HAND),
    above = { from: [arm.elbow[0], -3, arm.elbow[2] + 0.5], along: [0, 1, 0] },
    elbow = pulled_elbow(body, arm, kept, above),
    after = arm_with({ ...kept, elbow }).arm;
  assert.ok(after.elbow[2] > arm.elbow[2] + 0.005);
  assert.ok(apart(after.wrist, arm.wrist) < 1e-3);
});

test("trunk, neck and collarbone stop where they can go no farther", () => {
  const circle = circle_of_numbers("collar", [10, 0], 0);
  assert.deepEqual(circle.at(5), [15, 0]);
  assert.deepEqual(circle.at(90), [10 + circle.range[1], 0]);
  assert.ok(circle.range[1] < 40);
});

test("a change can be made at every position of a sign at once", () => {
  let pose = add_sign_position(with_hand(BLANK_POSE, 0, "r", HAND), 0);
  pose = with_hand(pose, 1, "r", { arm: [14, 8, 14], elbow: 10 });
  const now = pose.positions[0].r,
    next = with_body(
      with_hand(pose, 0, "r", {
        arm: [now.arm[0], now.arm[1] + 3, now.arm[2]],
        elbow: 20,
      }),
      0,
      { head: [5, 0, 0] },
    ),
    after = everywhere(pose, next, 0);
  assert.deepEqual(after.positions[0], next.positions[0]);
  assert.deepEqual(after.positions[1].r.arm, [14, 11, 14]);
  assert.equal(after.positions[1].r.elbow, 30);
  assert.deepEqual(after.positions[1].head, [5, 0, 0]);
  after.positions[1].r.wrist.forEach((x, k) =>
    assert.ok(Math.abs(x - pose.positions[1].r.wrist[k]) < 1e-6),
  );
  // and never farther than it can go
  const far = with_body(pose, 0, { head: [400, 0, 0] });
  assert.ok(everywhere(pose, far, 0).positions[1].head[0] < 90);
  // taking a position away is no change to hand on
  const fewer = { ...pose, positions: pose.positions.slice(0, 1) };
  assert.equal(everywhere(pose, fewer, 0), fewer);
});
