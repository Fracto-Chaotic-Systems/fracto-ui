import { Euler, MathUtils, Quaternion } from "three";
import { ARKIT_BLENDSHAPES } from "@fracto/sdk/FractoExpressionCatalog.js";

const ARKIT = new Set(ARKIT_BLENDSHAPES);
const PHASES = [1, 2, 3];
const WAVE_SECONDS = 0.8;

/**
 * Movements a model stores as one wave in three phases (`hairRoll1`, `2`, `3`).
 * They only mean something together, so they are offered as one, `hairRoll`.
 */
export const wave_names = (names) =>
  names
    .filter((name) => name.endsWith("1"))
    .map((name) => name.slice(0, -1))
    .filter((base) => PHASES.every((phase) => names.includes(base + phase)));

/** Weights of the three phases that make the wave travel, at a moment. */
export const wave_weights = (amount, seconds) =>
  PHASES.map(
    (_, index) =>
      amount *
      (0.5 +
        0.5 * Math.cos(2 * Math.PI * (seconds / WAVE_SECONDS - index / 3))),
  );

/**
 * Joints that move something: those the skin follows, and their ancestors. A
 * cut-down model (a bust, say) keeps the whole skeleton but not its legs.
 */
function moving_joints(root) {
  const moving = new Set();
  root.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    const { skinIndex, skinWeight } = node.geometry.attributes;
    const followed = new Set();
    for (let vertex = 0; vertex < skinIndex.count; vertex++)
      for (let slot = 0; slot < 4; slot++)
        if (skinWeight.getComponent(vertex, slot) > 0.1)
          followed.add(skinIndex.getComponent(vertex, slot));
    for (const index of followed)
      for (
        let bone = node.skeleton.bones[index];
        bone?.isBone && !moving.has(bone);
        bone = bone.parent
      )
        moving.add(bone);
  });
  return moving;
}

/**
 * Manual control of a loaded model's rig, on top of whatever clip is playing.
 * Create it before any animation binds, while the joints stand at rest.
 *
 * Per frame: `release()` puts back what the clip last wrote, the clip advances,
 * then `apply(shapes, joints)` adds the manual values. The mixer skips values
 * that have not changed since its last write, so without `release()` an offset
 * would pile up on every frame of a still track.
 *
 * `shapes`: name → 0..1, added to the clip's value and kept within 0..1.
 *   A wave (see `wave_names`) runs with `seconds`.
 * `joints`: name → [forward, turn, side] degrees, about the character's own
 * axes (X, Y, Z at rest), so the same slider means the same thing on any joint.
 */
export function create_inventory_rig(root) {
  root.updateWorldMatrix(true, true);
  const joints = new Map(),
    shapes = new Map();
  const moving = moving_joints(root);
  root.traverse((node) => {
    if (moving.has(node) && node.name && !joints.has(node.name))
      joints.set(node.name, {
        node,
        rest: node.getWorldQuaternion(new Quaternion()),
      });
    if (!node.isMesh || !node.morphTargetInfluences) return;
    for (const [name, index] of Object.entries(
      node.morphTargetDictionary || {},
    )) {
      if (!shapes.has(name)) shapes.set(name, []);
      shapes.get(name).push({ influences: node.morphTargetInfluences, index });
    }
  });
  const face = ARKIT_BLENDSHAPES.filter((name) => shapes.has(name));
  const head = [...joints.keys()].find((name) => /^head$/i.test(name));
  const waves = wave_names([...shapes.keys()]);
  const phases = new Set(
    waves.flatMap((base) => PHASES.map((phase) => base + phase)),
  );
  let held = [];
  const add = (name, value) => {
    for (const { influences, index } of shapes.get(name) || []) {
      const base = influences[index];
      held.push(() => {
        influences[index] = base;
      });
      influences[index] = MathUtils.clamp(base + value, 0, 1);
    }
  };
  return {
    info: {
      face,
      movements: [
        ...[...shapes.keys()].filter(
          (name) => !ARKIT.has(name) && !phases.has(name),
        ),
        ...waves,
      ],
      joints: [...joints.keys()],
      head: !!head,
    },
    /** The head joint, for close-up framing, or null. */
    head: head ? joints.get(head).node : null,
    /** Whether these values include a wave, which needs time to pass. */
    waving: (shape_values = {}) => waves.some((name) => shape_values[name] > 0),
    release() {
      for (const restore of held) restore();
      held = [];
    },
    apply(shape_values = {}, joint_values = {}, seconds = 0) {
      for (const [name, value] of Object.entries(shape_values)) {
        if (!value) continue;
        if (waves.includes(name))
          wave_weights(value, seconds).forEach((weight, index) =>
            add(name + PHASES[index], weight),
          );
        else add(name, value);
      }
      for (const [name, degrees] of Object.entries(joint_values)) {
        const joint = joints.get(name);
        if (!joint || !degrees.some(Boolean)) continue;
        const { node, rest } = joint;
        const base = node.quaternion.clone();
        held.push(() => node.quaternion.copy(base));
        const turn = new Quaternion().setFromEuler(
          new Euler(...degrees.map(MathUtils.degToRad), "YXZ"),
        );
        // The character-space turn, expressed in the joint's own axes.
        node.quaternion.multiply(
          rest.clone().invert().multiply(turn).multiply(rest),
        );
      }
    },
  };
}
