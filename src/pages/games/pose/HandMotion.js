/**
 * Letters that move. A shape begins as its `wrist` and `arm` say; `motion` is where it goes from there:
 *
 *   { finger, positions: [{ at, wrist, arm, stop }] }
 *
 * `at`: seconds from the beginning; `wrist`: as in a shape; `arm`: how far the hand is from its usual place
 * (SigningArm.js); `stop`: the hand comes to rest there for an instant, as at the corners of a Z. Elsewhere it goes through in a
 * curve. `finger`: the one that draws. The fingers keep their shape.
 */
import { REST, place_finger, wrist_turn } from "./HandPose.js";
import { rotate } from "../population/KitMovement.js";

/** Eases in and out: speed, and how it changes, are nothing at both ends. */
export const smooth = (t) => t * t * t * (t * (6 * t - 15) + 10);
const flat = ({ wrist, arm }) => [...wrist, ...arm];

export const beginning = ({ wrist, arm = [0, 0, 0] }) => ({
  at: 0,
  wrist,
  arm,
  stop: true,
});
export const positions_of = (shape) => [
  beginning(shape),
  ...(shape.motion?.positions ?? []),
];
export const seconds_of = (shape) => positions_of(shape).at(-1).at;

/**
 * What a row of positions [{ at, stop }] is at a moment, `values` the numbers of each. From one rest to the next it goes in one
 * stroke, and in a curve through what lies between.
 */
export function through(all, values, seconds) {
  const last = all.length - 1;
  if (seconds <= 0 || !last) return values[0];
  if (seconds >= all[last].at) return values[last];
  let first = 0;
  let end = last;
  all.forEach(({ at, stop }, i) => {
    if (stop && at <= seconds) first = i;
  });
  for (let i = last; i > first; i--) if (all[i].stop) end = i;
  const from = all[first].at,
    whole = all[end].at - from,
    now = from + whole * smooth((seconds - from) / whole);
  let i = first;
  while (i < end - 1 && all[i + 1].at <= now) i++;
  const long = all[i + 1].at - all[i].at,
    t = (now - all[i].at) / long,
    [p, q] = [values[i], values[i + 1]];
  // how fast it goes through a position: from the one before to the one after it
  const speed = (k) => {
    const [a, b] = [Math.max(first, k - 1), Math.min(end, k + 1)];
    return values[a].map(
      (v, n) => (values[b][n] - v) / (all[b].at - all[a].at),
    );
  };
  const [u, v] = [speed(i), speed(i + 1)];
  return p.map(
    (x, n) =>
      x * (2 * t ** 3 - 3 * t ** 2 + 1) +
      u[n] * long * (t ** 3 - 2 * t ** 2 + t) +
      q[n] * (3 * t ** 2 - 2 * t ** 3) +
      v[n] * long * (t ** 3 - t ** 2),
  );
}
/** Where wrist and arm are at a moment. */
export function motion_at(shape, seconds) {
  const all = positions_of(shape),
    now = through(all, all.map(flat), seconds);
  return { wrist: now.slice(0, 3), arm: now.slice(3) };
}

/** The same letter twice: a quick shake ahead, of the arm, with a small one after it. [seconds, centimetres ahead] */
const SHAKE = [
  [0, 0],
  [0.12, 3.5],
  [0.25, 0],
  [0.34, 1.4],
  [0.45, 0],
];
export const SHAKE_SECONDS = SHAKE.at(-1)[0];
export function shake_at(shape, seconds) {
  const { wrist, arm } = motion_at(shape, seconds_of(shape));
  let ahead = 0;
  for (let i = 1; i < SHAKE.length; i++) {
    const [[a, x], [b, y]] = [SHAKE[i - 1], SHAKE[i]];
    if (seconds > a && seconds <= b)
      ahead =
        x + ((y - x) * (1 - Math.cos((Math.PI * (seconds - a)) / (b - a)))) / 2;
  }
  return { wrist, arm: [arm[0], arm[1], arm[2] + ahead] };
}

/** Where the tip that draws is in the axes of a hand that is held straight up. */
export const tip_of = (
  hand,
  shape,
  wrist,
  finger = shape.motion?.finger ?? "index",
) =>
  rotate(
    wrist_turn(wrist),
    place_finger(hand, finger, (shape.fingers ?? REST.fingers)[finger])
      .points[3],
  );

// -- changing it; every one of these gives a new shape
const with_positions = (shape, positions) => {
  const { motion, ...still } = shape;
  if (!positions.length) return still;
  return {
    ...still,
    motion: {
      finger: motion?.finger ?? "index",
      positions: positions.map((each, i) =>
        i === positions.length - 1 ? { ...each, stop: true } : each,
      ),
    },
  };
};
/** Changes wrist, arm or stop of one position; 0 is the beginning. */
export const with_position = (shape, i, change) =>
  i
    ? with_positions(
        shape,
        shape.motion.positions.map((each, k) =>
          k === i - 1 ? { ...each, ...change } : each,
        ),
      )
    : {
        ...shape,
        wrist: change.wrist ?? shape.wrist,
        arm: change.arm ?? shape.arm ?? [0, 0, 0],
      };
/** Another position after this one: halfway to the next, or the same again, a moment later. */
export function add_position(shape, i) {
  const all = positions_of(shape),
    next = all[i + 1],
    at = next ? (all[i].at + next.at) / 2 : all[i].at + 0.3,
    added = { at, ...motion_at(shape, at), stop: false };
  return with_positions(shape, [
    ...all.slice(1, i + 1),
    added,
    ...all.slice(i + 1),
  ]);
}
export const remove_position = (shape, i) =>
  with_positions(
    shape,
    positions_of(shape).filter((_, k) => k && k !== i),
  );
/** How long the hand takes from the position before to this one; what comes after it is as much later or earlier. */
export function with_step(shape, i, seconds) {
  const all = positions_of(shape),
    by = all[i - 1].at + seconds - all[i].at;
  return with_positions(
    shape,
    all
      .slice(1)
      .map((each, k) => (k + 1 < i ? each : { ...each, at: each.at + by })),
  );
}
