/**
 * Both eyes on one thing. A docent's eyes are about 10 cm apart, so they do not turn in
 * parallel: each is turned toward the same point, and the nearer that is, the more they turn
 * in. What a movement says is where the point is (rule `eyes_on`); how far each eye turns
 * depends on where the individual has its eyes, how they are set at rest, and its nose.
 *
 * Directions are the head's own: `left` is the docent's left, `up` is up from its level look.
 */
import { chain, inverse, multiply, rotate, swing } from "./KitMovement.js";

const DEGREE = Math.PI / 180;
export const AHEAD = 5; // metres to what a docent looks at, unless a movement says otherwise
/** How far an eye turns at most, from straight ahead, in degrees. */
export const REACH = { in: 28, out: 24, up: 15, down: 20 };
// and how far for the whole of the face shapes that take the lids along
const LIDS = { in: 28, out: 28, up: 15, down: 20 };
const RAISED = 0.45; // of eyeWide..., when it looks up as far as it can: the lid goes along
const SIDES = [
  ["eye_l", "Left", 1],
  ["eye_r", "Right", -1],
];

const between = (low, x, high) => Math.min(high, Math.max(low, x));
/** Degrees to the docent's left and up, of a direction; -y is ahead. */
const angles_of = ([x, y, z]) => [
  Math.atan2(x, -y) / DEGREE,
  Math.atan2(z, Math.hypot(x, y)) / DEGREE,
];
const direction = (left, up) => [
  Math.sin(left * DEGREE) * Math.cos(up * DEGREE),
  -Math.cos(left * DEGREE) * Math.cos(up * DEGREE),
  Math.sin(up * DEGREE),
];
const mix = (a, b, t) => a + (b - a) * t;

/** What a body needs to look at things, or null if it has no two eyes. */
function eyes_of(body) {
  if (body.eyes !== undefined) return body.eyes;
  const joints = SIDES.map(([name]) => body.joint[name]);
  if (joints.includes(undefined)) return (body.eyes = null);
  const centres = joints.map((j) => body.head[j]),
    sight = body.sight ?? [direction(0, 0), direction(0, 0)];
  return (body.eyes = {
    joints,
    centres,
    sight,
    middle: centres[0].map((x, k) => (x + centres[1][k]) / 2),
    // the level look is the docent's own, not that of a spirit level
    level: (angles_of(sight[0])[1] + angles_of(sight[1])[1]) / 2,
  });
}

/**
 * How far each eye is to turn to look at a point: [{ left, up }] in degrees, left eye
 * first, `up` from the level look. `near`: how much of the look goes to a point `before` metres
 * in front of the tip of the nose instead (0 to 1). Where an eye cannot turn so far, both look at the nearest point that they
 * can: it moves away along the middle.
 */
export function gaze_at(
  body,
  left,
  up,
  distance = AHEAD,
  near = 0,
  before = 0,
) {
  const eyes = eyes_of(body);
  if (!eyes) return null;
  const way = direction(left, up + eyes.level),
    point = eyes.middle.map((x, k) => x + way[k] * distance);
  return eyes.centres.map((centre, i) => {
    const side = SIDES[i][2],
      to = (target) => {
        const [l, u] = angles_of(target.map((x, k) => x - centre[k]));
        return [
          side * between(-REACH.in, side * l, REACH.out),
          between(-REACH.down, u - eyes.level, REACH.up),
        ];
      };
    const far = to(point),
      close =
        near > 0 && body.nose
          ? to(body.nose.map((x, k) => (k === 1 ? x - before : x)))
          : far;
    return {
      left: mix(far[0], close[0], near),
      up: mix(far[1], close[1], near),
    };
  });
}

/** Turns the eyes of a pose, and with `values` the lids, as `gaze_at` says. */
export function look(body, turns, gaze, values) {
  if (!gaze) return;
  const { joints, sight, level } = eyes_of(body);
  gaze.forEach(({ left, up }, i) => {
    const j = joints[i],
      [, name, side] = SIDES[i],
      turn = swing(sight[i], direction(left, up + level)),
      own = multiply(inverse(body.rest[j]), multiply(turn, body.rest[j]));
    turns[j] = multiply(body.rest_turn[j], own);
    if (!values) return;
    const lid = (shape, by, whole) => {
      values[`eyeLook${shape}${name}`] = between(0, by / whole, 1);
    };
    lid("Out", side * left, LIDS.out);
    lid("In", -side * left, LIDS.in);
    lid("Up", up, LIDS.up);
    lid("Down", -up, LIDS.down);
    values[`eyeWide${name}`] = RAISED * between(0, up / LIDS.up, 1);
  });
}

// how a look down is shared: the eyes alone go so far, in degrees, before the head bows
const EASY = 12;
const BOWS = [
  ["neck_01", 0.4],
  ["head", 0.6],
];

/**
 * Bows the head and turns the eyes to a `point` in the docent's own space, such as where it is
 * to land; `much` (0 to 1) of the way there from what the pose has. The head bows until it is
 * inclined by `bow` degrees at most, however the pose holds it; the eyes do the rest. Under its chin or behind it, it looks as far down as it can.
 */
export function look_at(body, { turns, places }, point, much, bow, values) {
  const eyes = eyes_of(body),
    head = body.joint.head;
  if (!eyes || head === undefined || much <= 0) return;
  /** Degrees to the left and up from the level look, as the head is now. */
  const seen = () => {
    const at = chain(body, turns, places, head),
      turned = multiply(at.q, inverse(body.rest[head])),
      from = rotate(
        turned,
        eyes.middle.map((x, k) => x - body.head[head][k]),
      ).map((x, k) => x + at.p[k]),
      [x, y, z] = rotate(
        inverse(turned),
        point.map((v, k) => v - from[k]),
      );
    return [
      Math.atan2(x, Math.hypot(y, z)) / DEGREE,
      Math.atan2(z, Math.max(1e-3, -y)) / DEGREE - eyes.level,
      -angles_of(rotate(turned, [0, -1, 0]))[1], // how far the head is inclined
    ];
  };
  const [, high, inclined] = seen(),
    down = between(0, -high - EASY, Math.max(0, bow - inclined)) * much;
  for (const [name, share] of BOWS) {
    const j = body.joint[name];
    if (j === undefined) continue;
    const half = (down * share * DEGREE) / 2,
      nod = [Math.sin(half), 0, 0, Math.cos(half)];
    turns[j] = multiply(
      turns[j],
      multiply(inverse(body.rest[j]), multiply(nod, body.rest[j])),
    );
  }
  const [left, up] = seen();
  look(
    body,
    turns,
    gaze_at(
      body,
      between(-REACH.out, left, REACH.out) * much,
      between(-REACH.down, up, REACH.up) * much,
    ),
    values,
  );
}

/** How far the eyes of a pose have turned toward the nose from rest, in radians, left first. */
export function turned_in(body, turns) {
  const eyes = eyes_of(body);
  if (!eyes) return [0, 0];
  return eyes.joints.map((j, i) => {
    const own = multiply(inverse(body.rest_turn[j]), turns[j]),
      turn = multiply(multiply(body.rest[j], own), inverse(body.rest[j])),
      [now] = angles_of(rotate(turn, eyes.sight[i])),
      [rest] = angles_of(eyes.sight[i]);
    return SIDES[i][2] * (rest - now) * DEGREE;
  });
}

/** The point of a skin that is the tip of the nose: the foremost in the middle, under the eyes. */
export function nose_of(kit, skin) {
  const { position, count } = kit.parts.body,
    eye = kit.joint.eye_l,
    top = kit.skeleton[eye]?.head[2];
  if (eye === undefined) return null;
  if (kit.nose === undefined) {
    let first = Infinity;
    for (let v = 0; v < count; v++) {
      const [x, y, z] = position.subarray(v * 3, v * 3 + 3);
      if (Math.abs(x) < 0.004 && z < top && z > top - 0.1 && y < first) {
        first = y;
        kit.nose = v;
      }
    }
  }
  return kit.nose === undefined
    ? null
    : Array.from(skin.subarray(kit.nose * 3, kit.nose * 3 + 3));
}
