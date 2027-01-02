import {
  chain,
  inverse,
  multiply,
  rotate,
  swing,
} from "../population/KitMovement.js";

/**
 * The arm that signs. The hand has its place in front of the shoulder, a little ahead of the body, and is upright there with its
 * palm to the reader; the letter turns it from that. Elbow and forearm go wherever they have to for it, the elbow low and near
 * the side, and the wrist makes up for the lean of the forearm. In the space of a character z is up and -y ahead.
 *
 * `arm`: how far the hand is from its usual place, [out, up, ahead] in centimetres of a docent of average size; on another one
 * it goes with the length of the arm.
 */
const PLACE = [4, 0, 17]; // [out, up, ahead] of the shoulder
const AVERAGE = 36.1; // centimetres from the shoulder to the wrist
const REACH = [0.3, 0.985]; // of the whole arm: nearer the elbow cannot fold, farther it cannot stretch
const ELBOW = [0.3, -1, -0.1]; // where it hangs: a little out, down, a little back
export const ARM_LIMITS = [
  [-14, 14],
  [-16, 14],
  [-12, 16],
];
const { acos, atan2, cos, hypot, max, min, sin } = Math;
export const unit = (v) => v.map((x) => x / (hypot(...v) || 1));
const minus = (a, b) => a.map((x, k) => x - b[k]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** [out, up, ahead] of one side as [x, y, z] of the character, and back. */
export const to_character = (side, [out, up, ahead]) => [
  side === "r" ? -out : out,
  -ahead,
  up,
];
export const from_character = (side, [x, y, z]) => [
  side === "r" ? -x : x,
  z,
  -y,
];
/** How long upper arm and forearm are, in metres. */
function lengths_of(body, side) {
  const [shoulder, elbow, wrist] = ["upperarm", "lowerarm", "hand"].map(
    (name) => body.head[body.joint[`${name}_${side}`]],
  );
  return [hypot(...minus(elbow, shoulder)), hypot(...minus(wrist, elbow))];
}
/** Metres of this docent for a centimetre of `arm`. */
export const centimetre_of = (body, side) => {
  const [a, b] = lengths_of(body, side);
  return (a + b) / AVERAGE;
};
/** As far as an arm of that length can go that way. */
function within_reach(way, long) {
  const far = hypot(...way),
    can = min(REACH[1] * long, max(REACH[0] * long, far));
  return way.map((x) => (x * can) / (far || 1));
}
/** The same way, as far as this docent's arm can go. */
export function reachable(body, side, way) {
  const [a, b] = lengths_of(body, side);
  return within_reach(way, a + b);
}
/** The way from the shoulder to the wrist while signing, in the space of the character. */
export function to_hand_from_shoulder(body, side, arm = [0, 0, 0]) {
  const [a, b] = lengths_of(body, side),
    way = to_character(
      side,
      PLACE.map((x, k) => (x + arm[k]) * centimetre_of(body, side)),
    );
  return within_reach(way, a + b);
}

/** From the line between shoulder and wrist to the elbow: where it hangs, raised by so many degrees round that line. */
function where_elbow_hangs(side, ahead, swivel = 0) {
  const hang = to_character(side, ELBOW),
    down = unit(
      minus(
        hang,
        ahead.map((x) => x * dot(hang, ahead)),
      ),
    ),
    out = cross(ahead, down).map((x) => (side === "r" ? -x : x)),
    angle = (swivel * Math.PI) / 180;
  return down.map((x, k) => x * cos(angle) + out[k] * sin(angle));
}
/** How far an elbow is raised; `near`: what is taken if it is on the line, and of ways round the nearest to it. */
export function swivel_of(side, to_wrist, to_elbow, near = 0) {
  const ahead = unit(to_wrist),
    off = minus(
      to_elbow,
      ahead.map((x) => x * dot(to_elbow, ahead)),
    );
  if (hypot(...off) < 1e-4) return near;
  const angle =
    (atan2(
      dot(off, where_elbow_hangs(side, ahead, 90)),
      dot(off, where_elbow_hangs(side, ahead)),
    ) *
      180) /
    Math.PI;
  // kept between -180 and 180
  return angle;
}
/** The collarbone lifted and drawn ahead by so many degrees: the turn of its joint. The shoulder goes along with the chest. */
export function collar_turn(body, side, [up, ahead]) {
  const joint = body.joint[`clavicle_${side}`];
  if (!up && !ahead) return body.rest_turn[joint];
  const above = body.rest[body.parent[joint]],
    half = (x) => (x * Math.PI) / 360,
    sign = side === "r" ? 1 : -1,
    lift = [0, sin(half(up)) * sign, 0, cos(half(up))],
    draw = [0, 0, sin(half(ahead)) * sign, cos(half(ahead))];
  return multiply(
    inverse(above),
    multiply(multiply(draw, lift), body.rest[joint]),
  );
}

/**
 * Raises the arm of one side to sign. Changes the turns; what the letter does with the hand comes after it (`pose_hand`), which
 * needs the answer: how the forearm leans, as a turn in the axes of the upright hand. `to`: where the hand is, from the shoulder, in the
 * space of the character, if it is not in the place for spelling. `swivel`: degrees that the elbow is raised, round the line from
 * shoulder to wrist; `collar`: of `collar_turn`, else the shoulder is let down.
 */
export function raise_to_sign(
  body,
  side,
  { turns, places },
  arm,
  to = null,
  { swivel = 0, collar = [0, 0] } = {},
) {
  const [upper, lower, hand, shoulder] = [
      "upperarm",
      "lowerarm",
      "hand",
      "clavicle",
    ].map((name) => body.joint[`${name}_${side}`]),
    at = (joint) => chain(body, turns, places, joint);
  // turns a joint by a turn that is said in the space of the character
  const turn = (joint, by) => {
    const above = at(body.parent[joint]).q;
    turns[joint] = multiply(
      inverse(above),
      multiply(by, multiply(above, turns[joint])),
    );
  };
  const point = (joint, end, to) =>
    turn(joint, swing(unit(minus(at(end).p, at(joint).p)), to));
  const axis = (k) =>
    rotate(
      multiply(at(hand).q, inverse(body.rest[hand])),
      body.hands[side].axes[k],
    );
  /** Turns a joint about a direction until the palm faces the way `to`, as nearly as it can. */
  const face = (joint, about, to) => {
    const flat = (v) =>
        minus(
          v,
          about.map((x) => x * dot(v, about)),
        ),
      [a, b] = [flat(axis(1)), flat(to)],
      angle = atan2(dot(cross(a, b), about), dot(a, b));
    turn(joint, [...about.map((x) => x * sin(angle / 2)), cos(angle / 2)]);
  };
  turns[shoulder] = collar_turn(body, side, collar);
  const [a, b] = lengths_of(body, side),
    way = to ? within_reach(to, a + b) : to_hand_from_shoulder(body, side, arm),
    far = hypot(...way),
    ahead = unit(way),
    // the elbow is off the line from shoulder to wrist, to where it hangs
    down = where_elbow_hangs(side, ahead, swivel),
    angle = acos(max(-1, min(1, (a * a + far * far - b * b) / (2 * a * far)))),
    elbow = ahead.map((x, k) => a * (x * cos(angle) + down[k] * sin(angle))),
    forearm = unit(minus(way, elbow));
  point(upper, lower, unit(elbow));
  point(lower, hand, forearm);
  const lean = swing([0, 0, 1], forearm);
  face(lower, forearm, rotate(lean, [0, -1, 0]));
  // the hand upright, its palm to the reader
  turn(hand, swing(unit(axis(0)), [0, 0, 1]));
  face(hand, [0, 0, 1], [0, -1, 0]);
  const [out, up, on] = from_character(side, forearm);
  return swing([1, 0, 0], [up, on, -out]);
}
