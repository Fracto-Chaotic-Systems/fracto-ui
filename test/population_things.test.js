import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { resolve_fire_colors } from "@fracto/sdk/FractoMaterialEffects.js";
import { lay_over } from "../src/pages/games/population/KitLayers.js";
import { pose_at } from "../src/pages/games/population/KitMovement.js";
import {
  grip_of,
  hold_things,
  thing_url,
} from "../src/pages/games/population/KitThings.js";

const KNUCKLES = ["index_01", "middle_01", "ring_01", "pinky_01"];
const names = ["hand", ...KNUCKLES].map((name) => `${name}_l`);
const knuckle = [
  [0, 0.1, 0.03],
  [0, 0.1, 0.01],
  [0, 0.1, -0.01],
  [0, 0.1, -0.03],
];
const kit = {
  joint: Object.fromEntries(names.map((name, i) => [name, i])),
  hands: {
    sides: {
      l: { joints: Object.fromEntries(KNUCKLES.map((n, i) => [n, knuckle[i]])) },
    },
    handles: {
      grip: { radius: 0.016, l: { at: [0.02, 0.08, 0], way: [0, 0, 1] } },
    },
  },
};
const half = Math.SQRT1_2;
/** A hand, `size` times the kit's, whose joint is turned at rest. */
const body = (size) => ({
  joint: kit.joint,
  parent: [-1, 0, 0, 0, 0],
  head: [[1, 2, 3], ...knuckle.map((p) => p.map((x, c) => x * size + c + 1))],
  rest: names.map(() => [half, 0, 0, half]),
  rest_turn: names.map(() => [half, 0, 0, half]),
  rest_place: names.map(() => [0, 0, 0]),
});
const near = (a, b) =>
  a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-6, `${a} is not ${b}`));

test("a handle lies in the hand, and is as large as the hand is", () => {
  const { place, turn, size, joint } = grip_of(kit, body(1.2), "l", "grip");
  near([size, joint], [1.2, 0]);
  // seen from the character: at the place in the palm, along the way of the handle
  const rest = new THREE.Quaternion(half, 0, 0, half),
    seen = (v) => new THREE.Vector3(...v).applyQuaternion(rest).toArray();
  near(seen(place), [0.024, 0.096, 0]);
  near(
    seen(new THREE.Vector3(0, 1, 0).applyQuaternion(turn).toArray()),
    [0, 0, 1],
  );
  assert.equal(grip_of(kit, body(1), "l", "spoon"), null);
  assert.equal(
    thing_url("hand-torch", "/"),
    "/api/asset/environment-catalog/hand-torch/files/runtime/hand_torch.glb",
  );
});

const model = () => ({
  scene: new THREE.Group(),
  effects: [{ type: "fire", anchor: [0, 0.2, 0], size: 0.2, intensity: 1, speed: 1 }],
});
const torch = (there, burns) => [
  { what: "hand-torch", side: "l", handle: "grip", there, burns },
];

test("it is in the hand only as long as the movement says, and burns in the torch's colour", () => {
  const bones = names.map(() => new THREE.Bone()),
    asked = [];
  let ready = null;
  const held = hold_things(kit, body(1.1), bones, 12, {
    get: (name) => asked.push(name) && ready,
  });
  held.show();
  assert.deepEqual(asked, [], "not fetched before it is needed");
  held.show(torch(1, 1));
  assert.equal(bones[0].children.length, 0, "still on its way");
  ready = model();
  held.show(torch(0.5, 0));
  const [root] = bones[0].children;
  near(root.scale.toArray(), [0.55, 0.55, 0.55]);
  assert.deepEqual(held.flames(), []);
  held.show(torch(1, 0.5));
  const [flame] = held.flames();
  assert.equal(flame.strength, 0.5);
  // world 12 belongs to torch 3
  const { body: red, core } = resolve_fire_colors(3);
  assert.ok(
    flame.colour.equals(new THREE.Color(red).lerp(new THREE.Color(core), 0.3)),
  );
  held.show([]);
  assert.equal(root.visible, false);
  assert.deepEqual(held.flames(), []);
  held.dispose();
  assert.equal(bones[0].children.length, 0);
});

test("a thing goes along under another gesture, held steady all the while", () => {
  const still = {
      turns: [],
      places: [],
      values: [],
      frames: 40,
      fps: 10,
    },
    layer = { ...still, much: new Map() },
    ramp = [0, ...Array(38).fill(1), 0];
  const carry = lay_over(
      {
        ...layer,
        steady: 20,
        rules: [
          { rule: "holds", what: "hand-torch", side: "l", handle: "grip", there: ramp, burns: ramp },
        ],
      },
      still,
    ),
    wave = lay_over(layer, carry),
    there = (movement, seconds) =>
      pose_at(body(1), movement, seconds).holds[0].there;
  assert.deepEqual([0, 0.05, 2, 3.9].map((t) => there(carry, t)), [0, 0.5, 1, 0]);
  assert.deepEqual([0, 0.05, 2, 3.9].map((t) => there(wave, t)), [1, 1, 1, 1]);
  assert.deepEqual(pose_at(body(1), still, 1).holds, []);
});
