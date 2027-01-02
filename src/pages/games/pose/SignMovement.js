/**
 * Signs as movements: whatever plays a movement (KitMovement.js: a docent on a page, a team, a step of a script) plays a sign, by
 * the name it has in the vocabulary (root ADR-0043). A sign that is a movement and nothing else is that movement; one with hands is worked out
 * for each docent, over the movement it names or over standing at ease.
 */
import { full_genome, shape_of } from "../population/KitGenes.js";
import { hands_of } from "../population/KitHand.js";
import { known_shape } from "../population/KitHandShape.js";
import { body_of } from "../population/KitCharacter.js";
import { moment_of, pose_at, values_at } from "../population/KitMovement.js";
import { shape_of_known } from "./HandPose.js";
import {
  plain_shapes,
  prepare_sign,
  seconds_of_sign,
  spots_of,
} from "./SignPose.js";

const FPS = 30;

/** All shapes of the hand there are, by name: plain ones, those of the kit, and the letters made on the tab "hands". */
export function all_shapes(kit, person, letters) {
  const shape = shape_of(kit, full_genome(kit, person.genes), person.id),
    { r } = hands_of(kit, body_of(kit, shape.joints), shape.parts.body);
  return {
    ...plain_shapes(r),
    ...Object.fromEntries(
      Object.keys(kit.hands.shapes).map((name) => [
        name,
        shape_of_known(r, known_shape(kit, name, "r")),
      ]),
    ),
    ...letters,
  };
}

/**
 * What a sign is laid over, ready to play: { movement, manner }, as `prepare_sign` has them. A sign says what, and a manner how: a flirty wave, a
 * delighted greeting. So hands and gestures of an arm are laid over the whole body of the manner; a sign that has a body of its own takes
 * only its face, hair and swatch. `under`: what a gesture of an arm lies on, if there is no manner.
 */
export async function beneath_sign(library, pose, { under, manner }) {
  if (!pose.movement)
    return { movement: manner ? await library(manner) : null, manner: null };
  const movement = await library(pose.movement, manner || under);
  return {
    movement,
    manner: manner && !movement.base ? await library(manner) : null,
  };
}

/** One sign, as a movement. `movement`, `manner`: of `beneath_sign`; `rest`: in what it stands; `face`: its expression. */
export function sign_movement(
  name,
  pose,
  { movement = null, manner = null, rest, shapes, face = [] },
) {
  if (movement && !pose.positions.length) {
    const plain = { ...movement, name };
    if (!face.length && !manner && !pose.turned) return plain;
  }
  const known = new WeakMap();
  const sign_of = (body) => {
    if (!known.has(body))
      known.set(
        body,
        prepare_sign(body, pose_at(body, rest, 0), pose, {
          shapes,
          spots: spots_of(body, body.skin),
          face,
          movement,
          manner,
          rest,
        }),
      );
    return known.get(body);
  };
  return {
    name,
    fps: FPS,
    frames: Math.ceil(seconds_of_sign(pose, movement) * FPS) + 1,
    made: {
      pose: (body, seconds, alive) => sign_of(body).play(seconds, alive),
      values: (seconds, alive) =>
        movement
          ? values_at(movement, seconds)
          : values_at(rest, moment_of(rest, alive)),
    },
    // it can be signed while standing, walking or running; then it is looked at where one walks
    ...(movement
      ? {}
      : {
          stands: rest.name,
          stage: rest.stage,
          clings: !!(rest.cycle || rest.clings),
        }),
  };
}

/**
 * `open(id, { under, manner })`: a sign of the vocabulary, as a movement; `under`: in what the docent stands or walks, `manner`: the
 * movement that says how it is meant, or neither. `library`: of the movements; `vocabulary`: of `load_vocabulary`, or null, and then there is
 * no sign to play.
 */
export function create_sign_library({ kit, person, library, vocabulary }) {
  const { signs = {}, letters, expressions } = vocabulary ?? {};
  const known = new Map();
  let shapes = null;
  return (id, { under = "idle", manner = null } = {}) => {
    const pose = signs[id]?.pose;
    if (!pose) return Promise.reject(new Error("sign_not_made"));
    const key = [id, under, manner ?? ""].join(" ");
    if (!known.has(key)) {
      shapes ??= all_shapes(kit, person, letters);
      const made = Promise.all([
        library(under),
        beneath_sign(library, pose, { under, manner }),
      ]).then(([rest, beneath]) =>
        sign_movement(id, pose, {
          ...beneath,
          rest,
          shapes,
          face: expressions.get(pose.face) ?? [],
        }),
      );
      made.catch(() => known.delete(key)); // so that it can be tried again
      known.set(key, made);
    }
    return known.get(key);
  };
}
