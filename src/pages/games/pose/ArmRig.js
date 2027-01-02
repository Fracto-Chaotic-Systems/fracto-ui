/**
 * An arm that signs, taken by its joints: what turning one of them does to the hand as it is kept (SignPose.js), and how far each can
 * go. Pure. The hand goes on being kept by its place at the body, so that a sign still fits docents of every size; the joints are a way
 * of moving it.
 *
 * Reckoned in [out, up, ahead], which is the same for both sides. A hand that is upright has its own axes, [up, to the reader, to the
 * other side of the body] (HandPose.js).
 */
import {
  chain,
  inverse,
  multiply,
  rotate,
  swing,
} from "../population/KitMovement.js";
import { wrist_axes, wrist_of, wrist_turn } from "./HandPose.js";
import {
  SIGN_ARM,
  SIGN_HEAD,
  SIGN_SHOULDER,
  SIGN_TRUNK,
} from "./SignLimits.js";
import {
  centimetre_of,
  from_character,
  swivel_of,
  to_character,
  unit,
} from "./SigningArm.js";

/** Degrees that the joints of an arm can go, as people's do and a little more, since docents are limber. */
export const ARM_RANGE = {
  flex: [20, 147], // of the elbow, 0: straight; no arm that signs is quite straight (`within_reach`)
  turned: [-110, 95], // of the forearm: palm up, palm down; 0: the thumb up, when the elbow is at the side
  bend: [-75, 90], // of the wrist: back, toward the palm
  aside: [-40, 36], // toward the little finger, toward the thumb
  rolled: [-85, 110], // of the upper arm about itself: forearm away from the body, across it and behind it
  back: 55, // the upper arm behind the body
  across: 45, // and before it, to the other side
};
const DEGREE = Math.PI / 180;
const { acos, asin, atan2, cos, hypot, max, min, sin } = Math;
const minus = (a, b) => a.map((x, k) => x - b[k]);
const plus = (a, b) => a.map((x, k) => x + b[k]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const about = (axis, degrees) => {
  const half = (degrees * DEGREE) / 2;
  return [...axis.map((x) => x * sin(half)), cos(half)];
};
/** Degrees from a to b, seen along an axis to which both are made square. */
function angle_about(axis, a, b) {
  const flat = (v) =>
      minus(
        v,
        axis.map((x) => x * dot(v, axis)),
      ),
    [p, q] = [flat(a), flat(b)];
  return atan2(dot(cross(p, q), axis), dot(p, q)) / DEGREE;
}
const beyond = (x, [least, most]) => max(0, least - x, x - most);

/** From the axes of an upright hand to those of a character, and back. */
export const hand_to_character = (side, [along, palm, inward]) =>
  to_character(side, [-inward, along, palm]);
const character_to_hand = (side, v) => {
  const [out, up, ahead] = from_character(side, v);
  return [up, ahead, -out];
};

/** A turn that is said in the space of the character, in the axes of an upright hand; in a mirror it goes the other way round. */
export const turn_in_hand = (side, turn) => [
  ...character_to_hand(side, turn.slice(0, 3)).map((x) =>
    side === "r" ? x : -x,
  ),
  turn[3],
];
/** Where the joints of an arm are, in the space of the character, and how the hand stands (`hand`, in its own axes). */
export function arm_of(body, now, side, wrist) {
  const at = (name) =>
    chain(body, now.turns, now.places, body.joint[`${name}_${side}`]).p;
  return {
    side,
    shoulder: at("upperarm"),
    elbow: at("lowerarm"),
    wrist: at("hand"),
    hand: wrist_turn(wrist),
  };
}

/** What the joints of an arm do, in degrees (`ARM_RANGE`); `rolled` and `turned` are null where they cannot be told. */
export function angles_of({ side, shoulder, elbow, wrist, hand }) {
  const way = (a, b) => unit(from_character(side, minus(b, a))),
    upper = way(shoulder, elbow),
    fore = way(elbow, wrist),
    flex = acos(max(-1, min(1, dot(upper, fore)))) / DEGREE,
    hinge = flex > 6 && flex < 174 ? unit(cross(upper, fore)) : null,
    // the hand seen from the forearm
    lean = swing([1, 0, 0], [fore[1], fore[2], -fore[0]]),
    [bend, aside, round] = wrist_of(multiply(inverse(lean), hand)),
    [along, palm, inward] = rotate(
      multiply(lean, about([1, 0, 0], round)),
      [0, 1, 0],
    ),
    faces = [-inward, along, palm];
  return {
    flex,
    bend,
    aside,
    turned: hinge && angle_about(fore, hinge, faces),
    rolled:
      hinge && upper[1] < 0.9
        ? angle_about(
            upper,
            rotate(swing([0, -1, 0], upper), [-1, 0, 0]),
            hinge,
          )
        : null,
    upper,
  };
}

/** By how many degrees, all together, an arm is beyond what it can do. */
export function strain_of(arm) {
  const { flex, bend, aside, turned, rolled, upper } = angles_of(arm),
    [out, , ahead] = upper,
    R = ARM_RANGE;
  return (
    beyond(flex, R.flex) +
    beyond(bend, R.bend) +
    beyond(aside, R.aside) +
    (turned === null ? 0 : beyond(turned, R.turned)) +
    (rolled === null ? 0 : beyond(rolled, R.rolled)) +
    max(0, asin(max(-1, min(1, -ahead))) / DEGREE - R.back) +
    // behind the back an arm gets less far across than before the chest
    max(
      0,
      asin(max(-1, min(1, -out))) / DEGREE -
        (ahead > 0 ? R.across : R.across / 2),
    )
  );
}

/**
 * The joints that can be turned, and the circles each has: { axis, mark }, in the space of the character. `mark`: a direction square to the axis
 * that goes along with the joint, so that one sees on the circle where it is.
 */
export const JOINTS = ["trunk", "neck", "collar", "shoulder", "elbow", "wrist"];
export const ARM_JOINTS = ["collar", "shoulder", "elbow", "wrist"];
const square = (axis, v) => {
  const flat = minus(
    v,
    axis.map((x) => x * dot(v, axis)),
  );
  return hypot(...flat) > 1e-3 ? unit(flat) : null;
};
const any_square = (axis) =>
  square(axis, [0, 0, 1]) ?? square(axis, [0, -1, 0]) ?? [1, 0, 0];

export function circles_of(joint, arm, hand) {
  const { side, shoulder, elbow, wrist } = arm,
    circle = (axis, toward) => {
      const a = unit(axis);
      return { axis: a, mark: (toward && square(a, toward)) ?? any_square(a) };
    },
    upper = minus(elbow, shoulder),
    fore = minus(wrist, elbow),
    hinge = cross(upper, fore);
  if (joint === "wrist") {
    const fingers = hand_to_character(side, rotate(arm.hand, [1, 0, 0])),
      palm = hand_to_character(side, rotate(arm.hand, [0, 1, 0]));
    return wrist_axes(hand.wrist).map((axis, i) =>
      circle(hand_to_character(side, axis), i === 2 ? palm : fingers),
    );
  }
  if (joint === "elbow")
    return [
      // stretched out, it folds ahead and up
      circle(
        hypot(...hinge) > 1e-5 ? hinge : to_character(side, [-1, 0, 0]),
        fore,
      ),
      circle(fore, hand_to_character(side, rotate(arm.hand, [0, 1, 0]))),
    ];
  if (joint === "shoulder")
    return [
      circle([1, 0, 0], upper),
      circle([0, 1, 0], upper),
      circle(upper, fore),
    ];
  return [];
}

/** The arm with one of its joints turned by so many degrees about an axis; what is beyond the joint goes along. */
function turned_arm(arm, joint, axis, degrees) {
  const turn = about(axis, degrees),
    { side, shoulder, elbow } = arm,
    round = (point, middle) => plus(middle, rotate(turn, minus(point, middle))),
    hand = multiply(turn_in_hand(side, turn), arm.hand);
  if (joint === "wrist") return { ...arm, hand };
  if (joint === "elbow")
    return { ...arm, wrist: round(arm.wrist, elbow), hand };
  return {
    ...arm,
    elbow: round(elbow, shoulder),
    wrist: round(arm.wrist, shoulder),
    hand,
  };
}

/** What is to be kept of a hand whose arm has gone from one place to another. */
function as_kept(body, from, to, hand) {
  const size = centimetre_of(body, from.side),
    by = from_character(from.side, minus(to.wrist, from.wrist)),
    arm = hand.arm.map((x, k) => x + by[k] / size);
  if (arm.some((x, k) => beyond(x, SIGN_ARM[k]) > 0.05)) return null;
  return {
    arm,
    elbow: swivel_of(
      from.side,
      minus(to.wrist, to.shoulder),
      minus(to.elbow, to.shoulder),
      hand.elbow ?? 0,
    ),
    wrist: wrist_of(to.hand, hand.wrist[2]),
  };
}

/**
 * One circle of a joint of an arm, as it stands: { at(degrees), range: [least, most] }. `at`: what is to be kept of the hand then, never
 * farther than the joint can go. An arm that is beyond its range already can only go back.
 */
export function circle_of_arm(body, arm, hand, joint, axis) {
  const strained = strain_of(arm) + 0.5;
  const can = (degrees) => {
    const to = turned_arm(arm, joint, axis, degrees);
    return strain_of(to) <= strained && as_kept(body, arm, to, hand)
      ? to
      : null;
  };
  const far = (sign) => {
    let last = 0;
    for (let x = 3; x <= 180; x += 3) {
      if (!can(sign * x)) break;
      last = x;
    }
    return sign * last;
  };
  const range = [far(-1), far(1)];
  return {
    range,
    at(degrees) {
      const x = max(range[0], min(range[1], degrees));
      return as_kept(body, arm, turned_arm(arm, joint, axis, x), hand);
    },
  };
}

// -- trunk, neck and collarbone: three numbers each, or two, that are kept as they are
/** Head and trunk turn down, to the left and to the side, one after the other (`bow`): the axis of each, as the others have left it. */
export function circles_of_bow([, turned, tipped]) {
  const z = about([0, 0, 1], turned),
    y = multiply(z, about([0, 1, 0], tipped));
  const list = [rotate(y, [1, 0, 0]), [0, 0, 1], rotate(z, [0, 1, 0])],
    front = rotate(y, [0, -1, 0]),
    top = rotate(y, [0, 0, 1]);
  return list.map((axis, k) => ({
    axis,
    mark: square(axis, k === 1 ? front : top) ?? any_square(axis),
  }));
}
export const circles_of_collar = (side, [up, ahead]) => {
  const out = to_character(side, [
    cos(up * DEGREE) * cos(ahead * DEGREE),
    sin(up * DEGREE),
    cos(up * DEGREE) * sin(ahead * DEGREE),
  ]);
  const s = side === "r" ? 1 : -1;
  return [
    [0, s, 0],
    [0, 0, s],
  ].map((axis) => ({ axis, mark: square(axis, out) ?? any_square(axis) }));
};
const LIMITS = { trunk: SIGN_TRUNK, neck: SIGN_HEAD, collar: SIGN_SHOULDER };
/** One circle of these: as `circle_of_arm`, but `at` gives the numbers. */
export function circle_of_numbers(joint, numbers, ring) {
  const [least, most] = LIMITS[joint][ring],
    now = numbers[ring],
    range = [min(0, least - now), max(0, most - now)];
  return {
    range,
    at: (degrees) =>
      numbers.map((x, k) =>
        k === ring ? x + max(range[0], min(range[1], degrees)) : x,
      ),
  };
}

/** How the elbow goes round the line from shoulder to wrist, pulled toward a line of sight { from, along }; the hand stays. */
export function pulled_elbow(body, arm, hand, { from, along }) {
  const { shoulder, wrist, elbow } = arm,
    axis = unit(minus(wrist, shoulder)),
    strained = strain_of(arm) + 0.5;
  let best = null;
  for (let x = -180; x < 180; x += 2) {
    const turn = about(axis, x),
      to = plus(shoulder, rotate(turn, minus(elbow, shoulder))),
      off = minus(to, from),
      far = hypot(
        ...minus(
          off,
          along.map((v) => v * dot(off, along)),
        ),
      );
    if (best && far >= best.far) continue;
    if (strain_of({ ...arm, elbow: to }) > strained) continue;
    best = { far, to };
  }
  return best
    ? swivel_of(
        arm.side,
        minus(wrist, shoulder),
        minus(best.to, shoulder),
        hand.elbow ?? 0,
      )
    : (hand.elbow ?? 0);
}
export const is_arm = (joint) => ARM_JOINTS.includes(joint);
