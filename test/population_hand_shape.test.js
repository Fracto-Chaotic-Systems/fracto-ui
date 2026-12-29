import assert from "node:assert/strict";
import test from "node:test";
import {
  breadth,
  known_shape,
  set_hands,
} from "../src/pages/games/population/KitHandShape.js";
import { multiply } from "../src/pages/games/population/KitMovement.js";

const KNUCKLES = ["index_01", "middle_01", "ring_01", "pinky_01"];
const half = (degrees) => [
  Math.sin((degrees * Math.PI) / 360),
  0,
  0,
  Math.cos((degrees * Math.PI) / 360),
];
/** A hand of six joints and three points: at the wrist, on the palm, at a fingertip. */
const small_kit = () => {
  const names = ["hand", ...KNUCKLES, "index_02"],
    joints = {
      index_01: [0, 0.1, 0.03],
      middle_01: [0, 0.1, 0.01],
      ring_01: [0, 0.1, -0.01],
      pinky_01: [0, 0.1, -0.03],
      index_02: [0, 0.14, 0.03],
    };
  return {
    joint: Object.fromEntries(names.map((name, i) => [`${name}_r`, i])),
    hands: {
      sides: {
        r: {
          points: [0, 1, 2],
          place: [0, 0, 0, 0.01, 0.05, 0, 0, 0.18, 0.03],
          broad: [0, 0, 0, 0.002, 0, 0, 0, 0, 0],
          much: [0, 255, 255],
          joints,
        },
      },
      shapes: { bent: { r: { index_01: half(40), index_02: half(100) } } },
    },
  };
};
const docent = (kit, size, longer = 0) => {
  const wrist = [0.3, 0.2, 0.7],
    joints = new Float32Array(18);
  for (const [name, i] of Object.entries(kit.joint)) {
    const at = kit.hands.sides.r.joints[name.slice(0, -2)] ?? [0, 0, 0];
    at.forEach((x, c) => (joints[i * 3 + c] = wrist[c] + x * size));
  }
  joints[5 * 3 + 1] += longer; // what a gene for longer fingers does
  return { wrist, joints, skin: new Float32Array(9).fill(0.5) };
};
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test("the hand sits on the wrist, in the docent's own size", () => {
  const kit = small_kit(),
    { wrist, joints, skin } = docent(kit, 1.2);
  set_hands(kit, skin, joints, {});
  near(skin[7], wrist[1] + 0.18 * 1.2);
  near(skin[0], 0.5); // at the wrist the arm's own skin stays
});

test("fingers keep their lengths to one another, whatever the genes say", () => {
  const kit = small_kit(),
    { joints, skin } = docent(kit, 1, 0.02);
  set_hands(kit, skin, joints, {});
  near(joints[5 * 3 + 1] - joints[1 * 3 + 1], 0.04);
});

test("a hand is broader or slimmer within limits", () => {
  assert.ok(Math.abs(breadth({})) < 1e-9);
  assert.equal(breadth({ masc: 1, fem: 0, muscle: 1 }), 1);
  assert.equal(breadth({ masc: 0, fem: 1, muscle: 0.6 }), -0.6);
});

test("a known shape turns each joint from the one above it", () => {
  const kit = small_kit(),
    turns = known_shape(kit, "bent", "r");
  assert.deepEqual(
    turns.map(([joint]) => joint),
    [kit.joint.index_01_r, kit.joint.index_02_r],
  );
  multiply(turns[0][1], turns[1][1]).forEach((x, i) => near(x, half(100)[i]));
  assert.equal(known_shape(kit, "unknown", "r"), null);
  assert.equal(known_shape({}, "bent", "r"), null);
});

test("a kit without such hands is left alone", () => {
  const skin = new Float32Array([1, 2, 3]);
  set_hands({}, skin, new Float32Array(3), {});
  assert.deepEqual([...skin], [1, 2, 3]);
});
