/**
 * What is made from what (root ADR-0044): letters and shapes of the hand, movements and expressions go into signs, and a sign can be a
 * variant of another. Everything is named and never copied, so a change goes wherever it belongs. Pure.
 *
 * A variant is an entry with `of`, the sign that it varies; its `pose` holds only what is different there:
 *
 *   { left, face, movement, turned, positions: { at: { "1": { step, stop, r, l, head, trunk } }, after: [position], whole: [position] } }
 *
 * All of it is optional. `at`: changes of a position of the other sign, of a hand only what is different (`{ r: { wrist } }`). `after`: positions that
 * come after its last one. `step`: seconds since the position before, so that the times of the other sign can still change. `whole`: its own
 * positions instead, where some of the other sign's are left out; those follow nothing any more.
 */
import { BLANK_POSE, with_left } from "./SignPose.js";

const TOP = ["left", "face", "movement", "turned"];
const BODY = ["head", "trunk"];
const HAND = ["shape", "near", "arm", "wrist", "elbow", "shoulder", "touch"];
const SHORTEST = 0.05; // seconds between two positions
const round = (x, by = 10) => Math.round(x * by) / by || 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const filled = (object) => Object.keys(object).length > 0;

const tidy_hand = ({
  shape,
  near,
  arm,
  wrist,
  elbow = 0,
  shoulder = [0, 0],
  touch = null,
}) => ({
  shape,
  near,
  arm: arm.map((x) => round(x)),
  wrist: wrist.map((x) => round(x)),
  elbow: round(elbow),
  shoulder: shoulder.map((x) => round(x)),
  touch,
});
/** A whole pose, as it is kept. */
export const tidy_pose = (pose) => ({
  left: pose.left,
  face: pose.face ?? null,
  movement: pose.movement ?? null,
  turned: Math.round(pose.turned),
  positions: pose.positions.map((each, i, all) => ({
    at: round(each.at, 100),
    stop: !i || i === all.length - 1 || !!each.stop,
    r: tidy_hand(each.r),
    ...(pose.left === "own" ? { l: tidy_hand(each.l) } : {}),
    head: each.head.map((x) => round(x)),
    trunk: each.trunk.map((x) => round(x)),
  })),
});

const step_of = (positions, i) =>
  i ? round(positions[i].at - positions[i - 1].at, 100) : 0;
const apart = (keys, from, to) =>
  Object.fromEntries(
    keys
      .filter((key) => !same(from?.[key], to[key]))
      .map((key) => [key, to[key]]),
  );
function position_apart(before, after, i) {
  const from = before[i],
    to = after[i],
    out = apart([...BODY, "stop"], from, to);
  // the last position always stops, and may not be the last one in the other sign
  if (i === after.length - 1 || i === before.length - 1) delete out.stop;
  const step = step_of(after, i);
  if (step !== step_of(before, i)) out.step = step;
  for (const side of ["r", "l"])
    if (to[side]) {
      const hand = apart(HAND, from[side], to[side]);
      if (filled(hand)) out[side] = hand;
    }
  return out;
}

/** What is different in a pose from the one that it varies. */
export function changes_of(base, pose) {
  const from = tidy_pose(base ?? { ...BLANK_POSE, positions: [] }),
    to = tidy_pose(pose),
    out = apart(TOP, from, to),
    known = from.positions.length;
  if (to.positions.length < known)
    return { ...out, positions: { whole: to.positions } };
  const at = Object.fromEntries(
      from.positions
        .map((_, i) => [i, position_apart(from.positions, to.positions, i)])
        .filter(([, each]) => filled(each)),
    ),
    after = to.positions.slice(known).map(({ at: _, ...each }, i) => ({
      step: step_of(to.positions, known + i),
      ...each,
    }));
  if (filled(at) || after.length)
    out.positions = {
      ...(filled(at) ? { at } : {}),
      ...(after.length ? { after } : {}),
    };
  return out;
}

/** The pose of a variant: that of the sign it varies, with what is different. */
export function with_changes(base, changes) {
  const from = base ?? { ...BLANK_POSE, positions: [] },
    { positions: own = {}, ...top } = changes;
  let positions;
  if (own.whole) positions = own.whole;
  else {
    const steps = [
      ...from.positions.map((each, i) => {
        const { step, r, l, ...other } = own.at?.[i] ?? {};
        return {
          ...each,
          ...other,
          r: { ...each.r, ...r },
          ...(each.l || l ? { l: { ...(each.l ?? each.r), ...l } } : {}),
          step: step ?? step_of(from.positions, i),
        };
      }),
      ...(own.after ?? []),
    ];
    let at = 0;
    positions = steps.map(({ step, ...each }, i) => {
      at = i ? round(at + Math.max(SHORTEST, step), 100) : 0;
      return { ...each, at };
    });
  }
  const pose = { ...from, ...top, positions };
  return tidy_pose(with_left(pose, pose.left));
}

/** All signs with their whole poses; a variant of something that is not there, or of itself, has none. */
export function resolve_signs(signs) {
  const known = new Map();
  const pose_of = (id, above) => {
    const sign = signs[id];
    if (!sign || above.includes(id)) return undefined;
    if (!sign.of || !sign.pose) return sign.pose;
    if (!known.has(id)) {
      const base = pose_of(sign.of, [...above, id]),
        pose = base === undefined ? null : with_changes(base, sign.pose);
      // a variant of something that nobody has made has not been made either, until it has something of its own
      known.set(
        id,
        pose && (pose.movement || pose.positions.length) ? pose : null,
      );
    }
    return known.get(id);
  };
  return Object.fromEntries(
    Object.entries(signs).map(([id, sign]) => [
      id,
      { ...sign, pose: pose_of(id, []) ?? null },
    ]),
  );
}
/** A sign with its whole pose, as it is kept: of a variant only what is different. `signs`: all of them, whole. */
export const kept_sign = (sign, signs) =>
  sign.of && sign.pose
    ? { ...sign, pose: changes_of(signs[sign.of]?.pose, sign.pose) }
    : sign;

/**
 * Variants as they were, although the sign that they vary has changed: what would have followed becomes their own. `were`: whole signs from
 * before, by id. Gives { id: entry, as it is kept }; of their own variants nothing has to be changed.
 */
export const held_back = (signs, were, base) =>
  Object.fromEntries(
    Object.entries(were).map(([id, was]) => [
      id,
      { ...signs[id], pose: was.pose && changes_of(base, was.pose) },
    ]),
  );

/** What is different, one by one: [{ path, what, position, side }]; `position` is null for what goes for all of the sign. */
export function list_changes(changes) {
  const all = { position: null, side: null },
    { positions = {}, ...top } = changes ?? {},
    out = Object.keys(top).map((what) => ({ ...all, path: [what], what }));
  if (positions.whole)
    return [...out, { ...all, path: ["positions"], what: "positions" }];
  for (const [i, each] of Object.entries(positions.at ?? {})) {
    const position = Number(i),
      path = ["positions", "at", i];
    for (const [what, value] of Object.entries(each))
      if (what === "r" || what === "l")
        for (const part of Object.keys(value))
          out.push({
            path: [...path, what, part],
            what: part,
            position,
            side: what,
          });
      else out.push({ ...all, path: [...path, what], what, position });
  }
  if (positions.after?.length)
    out.push({ ...all, path: ["positions", "after"], what: "after" });
  return out;
}
/** The same without one of them, which then is again as in the other sign. */
export function without_change(changes, [key, ...path]) {
  const { [key]: own, ...others } = changes;
  if (!path.length) return others;
  const less = without_change(own, path);
  return filled(less) ? { ...others, [key]: less } : others;
}

/** What a sign is made of: { of, movement, face, shapes }; `shapes`: names, of letters too. */
export const made_of = ({ of, pose }) => ({
  of: of ?? null,
  movement: pose?.movement ?? null,
  face: pose?.face ?? null,
  shapes: [
    ...new Set(
      (pose?.positions ?? []).flatMap(({ r, l }) =>
        l ? [r.shape, l.shape] : [r.shape],
      ),
    ),
  ].sort(),
});
/** The signs that a change of something reaches, by id. `kind`: "of" (variants, and theirs), "movement", "face" or "shape". `signs`: whole. */
export function reached_by(signs, kind, name) {
  if (kind === "of") {
    const direct = Object.keys(signs).filter((id) => signs[id].of === name),
      all = new Set();
    for (const id of direct) {
      if (id === name) continue;
      all.add(id);
      for (const far of reached_by(
        Object.fromEntries(
          Object.entries(signs).filter(([each]) => each !== name),
        ),
        "of",
        id,
      ))
        all.add(far);
    }
    return [...all];
  }
  return Object.keys(signs).filter((id) => {
    const parts = made_of(signs[id]);
    return kind === "shape"
      ? parts.shapes.includes(name)
      : parts[kind] === name;
  });
}
