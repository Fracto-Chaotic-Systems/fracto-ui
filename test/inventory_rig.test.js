import assert from "node:assert/strict";
import test from "node:test";
import {
  AnimationClip,
  Bone,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  NumberKeyframeTrack,
  QuaternionKeyframeTrack,
  Skeleton,
  SkinnedMesh,
  Vector3,
} from "three";
import {
  ARKIT_BLENDSHAPES,
  EXPRESSION_FAMILIES,
} from "@fracto/sdk/FractoExpressionCatalog.js";
import { create_inventory_animation } from "../src/pages/games/InventoryAnimation.js";
import { create_inventory_rig } from "../src/pages/games/InventoryRig.js";
import { inventory_head_view } from "../src/pages/games/InventoryCamera.js";
import {
  face_regions,
  family_face_shapes,
  joint_part,
  joint_parts,
  rig_label,
} from "../src/pages/games/RigGroups.js";

const near = (actual, expected) =>
  actual.forEach((value, index) =>
    assert.ok(Math.abs(value - expected[index]) < 1e-6, `${actual}`),
  );

function character() {
  const root = new Group();
  const spine = new Bone(),
    head = new Bone(),
    tip = new Group();
  spine.name = "spine_01";
  head.name = "head";
  // The head joint's own axes are rolled, as exported rigs' are.
  head.quaternion.setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2);
  tip.position.set(1, 0, 0); // world up from the head at rest
  root.add(spine);
  spine.add(head);
  head.add(tip);
  const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  mesh.name = "face";
  mesh.morphTargetDictionary = { jawOpen: 0, hairAlert: 1 };
  mesh.morphTargetInfluences = [0, 0];
  root.add(mesh);
  // One vertex follows the head; the leg joint is left with nothing to move.
  const leg = new Bone();
  leg.name = "calf_l";
  spine.add(leg);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(3), 3));
  geometry.setAttribute(
    "skinIndex",
    new BufferAttribute(new Uint8Array([1, 2, 0, 0]), 4),
  );
  geometry.setAttribute(
    "skinWeight",
    new BufferAttribute(new Uint8Array([255, 0, 0, 0]), 4, true),
  );
  const skin = new SkinnedMesh(geometry, new MeshBasicMaterial());
  root.add(skin);
  skin.bind(new Skeleton([spine, head, leg]));
  const rest = head.quaternion.toArray();
  root.animations = [
    new AnimationClip("idle", 1, [
      new QuaternionKeyframeTrack("head.quaternion", [0, 1], [...rest, ...rest]),
      new NumberKeyframeTrack("face.morphTargetInfluences[0]", [0, 1], [0.25, 0.25]),
    ]),
    new AnimationClip("startle", 1, [
      new NumberKeyframeTrack("face.morphTargetInfluences[1]", [0, 1], [1, 1]),
    ]),
  ];
  const direction = () => {
    root.updateMatrixWorld(true);
    return tip.getWorldPosition(new Vector3()).toArray();
  };
  return { root, head, mesh, direction };
}

test("a family offers its own face shapes and keeps others in use visible", () => {
  assert.ok(family_face_shapes("blink").names.every((n) => n.startsWith("eye")));
  assert.ok(family_face_shapes("brows").names.every((n) => n.startsWith("brow")));
  const eyes = family_face_shapes("eyes", { jawOpen: 0.4, browInnerUp: 0 });
  assert.deepEqual(eyes.extra, ["jawOpen"]);
  for (const family of EXPRESSION_FAMILIES) {
    const { names } = family_face_shapes(family);
    assert.ok(names.length > 0, family);
    const whole = ["neutral", "emotion", "other"].includes(family);
    assert.equal(names.length === ARKIT_BLENDSHAPES.length, whole, family);
  }
});

test("every face shape has a region and every docent joint a body part", () => {
  assert.equal(
    face_regions(ARKIT_BLENDSHAPES).flatMap((group) => group.names).length,
    ARKIT_BLENDSHAPES.length,
  );
  for (const [name, part] of Object.entries({
    Root: "body",
    neck_01: "head",
    eye_l: "eyes",
    ear_02_r: "ears",
    lowerarm_twist_01_l: "arm_left",
    thumb_03_r: "hand_right",
    calf_r: "leg_right",
    toe_big_01_l: "foot_left",
    tunic_side_l_02: "clothing",
    tail_01: "other",
  }))
    assert.equal(joint_part(name), part, name);
  assert.deepEqual(
    joint_parts(["head", "tail", "pelvis"]).map((group) => group.part),
    ["body", "head", "other"],
  );
  assert.equal(rig_label("hairLeanLeft"), "hair lean left");
});

test("manual values add to a clip without piling up, and come off cleanly", () => {
  const { root, head, mesh, direction } = character();
  const rig = create_inventory_rig(root);
  const animation = create_inventory_animation(root);
  assert.deepEqual(rig.info, {
    face: ["jawOpen"],
    movements: ["hairAlert"],
    joints: ["spine_01", "head"],
    head: true,
  });
  const rest = head.quaternion.toArray();
  const frame = (shapes, joints, clip) => {
    rig.release();
    animation.select(clip);
    animation.update(0.1);
    rig.apply(shapes, joints);
  };
  for (let i = 0; i < 20; i++)
    frame({ jawOpen: 0.5, hairAlert: 0.3 }, { head: [90, 0, 0] });
  assert.equal(mesh.morphTargetInfluences[0], 0.75);
  assert.equal(mesh.morphTargetInfluences[1], 0.3);
  // Forward is the character's own forward (+Z), whatever the joint's axes are.
  near(direction(), [0, 0, 1]);
  frame({ jawOpen: 1 }, {});
  assert.equal(mesh.morphTargetInfluences[0], 1);
  frame({}, {});
  assert.equal(mesh.morphTargetInfluences[0], 0.25);
  near(head.quaternion.toArray(), rest);
});

test("clips are chosen by name; null stands at rest with manual values kept", () => {
  const { root, mesh } = character();
  const rig = create_inventory_rig(root);
  const animation = create_inventory_animation(root);
  assert.deepEqual(animation.names, ["idle", "startle"]);
  animation.select("startle");
  assert.deepEqual(mesh.morphTargetInfluences, [0, 1]);
  rig.apply({ jawOpen: 0.2 });
  rig.release();
  animation.select(null);
  animation.update(0.5);
  assert.deepEqual(mesh.morphTargetInfluences, [0, 0]);
  rig.apply({ jawOpen: 0.2 });
  assert.deepEqual(mesh.morphTargetInfluences, [0.2, 0]);
  rig.release();
  animation.select(undefined);
  assert.deepEqual(mesh.morphTargetInfluences, [0.25, 0]);
});

test("a wave in three phases is one movement that travels and comes off cleanly", () => {
  const root = new Group();
  const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  mesh.morphTargetDictionary = { hairRoll1: 0, hairRoll2: 1, hairRoll3: 2, hairLean1: 3 };
  mesh.morphTargetInfluences = [0, 0, 0, 0];
  root.add(mesh);
  const rig = create_inventory_rig(root);
  assert.deepEqual(rig.info.movements, ["hairLean1", "hairRoll"]);
  assert.equal(rig.waving({ hairRoll: 0 }), false);
  assert.equal(rig.waving({ hairRoll: 0.5 }), true);
  const at = (seconds) => {
    rig.apply({ hairRoll: 1 }, {}, seconds);
    const weights = [...mesh.morphTargetInfluences];
    rig.release();
    return weights;
  };
  near(at(0), [1, 0.25, 0.25, 0]);
  near(at(0.8 / 3), [0.25, 1, 0.25, 0]);
  // Together the weights stay level, so the hair moves without swelling.
  for (const seconds of [0, 0.1, 0.37])
    near([at(seconds).reduce((sum, weight) => sum + weight, 0)], [1.5]);
  assert.deepEqual(mesh.morphTargetInfluences, [0, 0, 0, 0]);
});

test("a model without a rig offers nothing and ignores manual values", () => {
  const rig = create_inventory_rig(new Group());
  assert.deepEqual(rig.info, { face: [], movements: [], joints: [], head: false });
  rig.apply({ jawOpen: 1 }, { head: [10, 0, 0] });
  rig.release();
});

test("the head view looks at the head from in front at any window shape", () => {
  const head = new Vector3(0, 1, 0);
  const wide = inventory_head_view(head, 0.3, 2, 38);
  const tall = inventory_head_view(head, 0.3, 0.5, 38);
  assert.ok(wide.position.z > 0.3);
  assert.ok(tall.position.z > wide.position.z);
  assert.equal(wide.target.x, 0);
  assert.ok(wide.target.y > 1);
});
