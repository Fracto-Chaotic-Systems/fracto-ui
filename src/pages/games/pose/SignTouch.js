/** A finger of a sign that touches the docent's own clothes: how the wrist is tipped so that it does, on docents of every size. Pure. */
import { chain, rotate } from "../population/KitMovement.js";
import {
  fingertip,
  moves_of,
  room_at,
  surface_of,
} from "../population/KitTouch.js";

const DEEP = [0.002, 0.0075]; // metres that the cloth gives way: a tap, and not into the skin below
const FARTHEST = 30; // degrees; a finger that needs more is somewhere else, and is left there
const minus = (a, b) => a.map((x, k) => x - b[k]);
const plus = (a, b) => a.map((x, k) => x + b[k]);
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const about = (axis, degrees) => {
  const half = (degrees * Math.PI) / 360;
  return [...axis.map((x) => x * Math.sin(half)), Math.cos(half)];
};

/** The least turn of the wrist, in the space of the character, with which the end of a finger presses the cloth a little; null: none does. */
export function press_with(body, side, digit, pose) {
  const move = moves_of(body, pose),
    { near } = surface_of(body, move),
    { tip, wide } = fingertip(body, side, digit, move),
    wrist = chain(body, pose.turns, pose.places, body.joint[`hand_${side}`]).p,
    from = minus(tip, wrist),
    here = near(tip);
  if (!here) return null;
  const to = cross(
      from,
      here.way.map((x) => -x),
    ),
    long = Math.hypot(...to);
  if (long < 1e-6) return null;
  const axis = to.map((x) => x / long),
    room = room_at(body, here.at) - 0.001,
    deep = Math.min(DEEP[1], Math.max(DEEP[0], room));
  /** How much farther in it would have to be, in metres. */
  const short = (degrees) => {
    const there = near(plus(wrist, rotate(about(axis, degrees), from)));
    return there ? there.far - wide + deep : null;
  };
  const begun = short(0),
    sign = begun > 0 ? 1 : -1;
  let a = 0,
    b = null;
  for (let x = 1; x <= FARTHEST; x++) {
    const still = short(sign * x);
    if (still === null) return null;
    if (still > 0 !== begun > 0) {
      b = sign * x;
      break;
    }
    a = sign * x;
  }
  if (b === null) return null;
  for (let i = 0; i < 14; i++) {
    const middle = (a + b) / 2;
    if (short(middle) > 0 === begun > 0) a = middle;
    else b = middle;
  }
  return about(axis, b);
}
