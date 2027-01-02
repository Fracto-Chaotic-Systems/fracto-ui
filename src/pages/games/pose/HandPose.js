/**
 * A shape of the hand as somebody makes it: for each joint of each finger three angles, in degrees from the hand at
 * rest: `bend` toward the palm, `aside` toward the thumb, `roll` about itself. All docents have the same hand (ADR-0037), so
 * a shape made on one is right on all, and the same for a left hand. Pure numbers, no three.js and no page.
 *
 * Everything is in the axes of the hand, as population/KitHand.js has them: along it, the way the palm faces, and
 * away from the little finger; metres from the wrist. `hand`: of `hands_of`.
 */
import { cross, dot, unit } from "../population/KitMath.js";
import { inverse, multiply, rotate } from "../population/KitMovement.js";

export const DIGITS = ["thumb", "index", "middle", "ring", "pinky"];
export const REST = Object.freeze({
  fingers: Object.freeze(
    Object.fromEntries(
      DIGITS.map((name) => [
        name,
        [0, 1, 2].map(() => Object.freeze([0, 0, 0])),
      ]),
    ),
  ),
  wrist: Object.freeze([0, 0, 0]), // bend toward the palm, aside toward the thumb, turned with the forearm
});
const DEGREE = Math.PI / 180;
const { abs, asin, atan2, cos, hypot, max, min, sin } = Math;
const clamp = (x, [a, b]) => min(b, max(a, x));
const minus = (a, b) => a.map((x, k) => x - b[k]);
const plus = (a, b, by = 1) => a.map((x, k) => x + b[k] * by);
const about = (axis, degrees) => {
  const half = (degrees * DEGREE) / 2;
  return [...axis.map((x) => x * sin(half)), cos(half)];
};

/** How far each joint can go, with a finger stretched out straight as 0: [least, most] for bend and aside. */
const LIMITS = {
  finger: [
    [
      [-35, 95],
      [-24, 24],
    ],
    [
      [-6, 115],
      [0, 0],
    ],
    [
      [-12, 90],
      [0, 0],
    ],
  ],
  // of the thumb from rest: it has no line of its own to be straight along
  thumb: [
    [
      [-60, 60],
      [-60, 40],
    ],
    [
      [-35, 40],
      [-70, 25],
    ],
    [
      [-30, 45],
      [-80, 40],
    ],
  ],
};
/**
 * Of the hand against one that is upright with its palm to the reader: tipped toward the palm, tipped aside toward the thumb, and
 * turned round, the palm toward the signer. What the wrist has to do for it depends on how the forearm leans.
 */
export const WRIST_LIMITS = [
  [-45, 130],
  [-60, 50],
  [-60, 180],
];
/** Ways in which the hand of a letter points. */
export const DIRECTIONS = {
  reader: { wrist: [0, 0, 0], arm: [0, 0, 0] }, // the palm to the reader, as most
  profile: { wrist: [0, 0, 90], arm: [0, 0, 0] }, // the reader sees it from the side: C, O
  across: { wrist: [90, 0, 80], arm: [0, 0, 0] }, // the fingers point sideways: G, H
  down: { wrist: [100, 0, 0], arm: [0, 0, 0] }, // P, Q
};
/**
 * The turn of the hand, in the axes of one that is upright: `bend` and `aside` tip it in one go,
 * whichever way they point together, and then the forearm turns with it. One after the other they would come to the same
 * thing when the hand is bent far down.
 */
export function wrist_turn([bend, aside, turned]) {
  const tip = hypot(bend, aside);
  return multiply(
    about([1, 0, 0], turned),
    tip < 1e-9 ? [0, 0, 0, 1] : about([0, -aside / tip, bend / tip], tip),
  );
}
/** The three angles of such a turn; of the ways round, `turned` comes nearest to `near`. */
export function wrist_of(turn, near = 0) {
  const [x, y, z, w] = turn,
    size = hypot(x, w);
  // tipped right over, there is no telling the forearm's turn: it stays as it was
  const over = size < 1e-9,
    twist = over ? about([1, 0, 0], near) : [x / size, 0, 0, w / size];
  let turned = over ? near : (2 * atan2(x, w)) / DEGREE;
  const [, ty, tz, tw] = multiply(inverse(twist), [x, y, z, w]),
    half = hypot(ty, tz),
    tip = (2 * atan2(half, tw)) / DEGREE,
    by = half < 1e-9 ? 0 : tip / half;
  turned += 360 * Math.round((near - turned) / 360);
  return [tz * by, -ty * by, turned];
}
/**
 * The axes of its three rings: [bend, aside, turn]. They stand square to one another however the hand is bent, so none does what
 * another does: the first tips the hand up and down, the last turns the forearm; the middle one tips a straight hand
 * aside, and rolls one that is bent down about its own fingers.
 */
export const wrist_axes = ([, , turned]) => {
  const round = about([1, 0, 0], turned);
  return [rotate(round, [0, 0, 1]), rotate(round, [0, -1, 0]), [1, 0, 0]];
};
/** The wrist, turned by one of its rings by so many degrees. */
export const turn_wrist = (wrist, ring, degrees, limits = WRIST_LIMITS) =>
  wrist_of(
    multiply(about(wrist_axes(wrist)[ring], degrees), wrist_turn(wrist)),
    wrist[2],
  ).map((x, k) => clamp(x, limits[k]));

/**
 * Two angles that bring something under the pointer. `off(angles)`: how far it is from there; `moved(angles, by)`: the angles
 * changed, within their limits.
 */
function under_pointer(start, off, moved) {
  let now = [...start],
    miss = off(now);
  for (let round = 0; round < 24 && hypot(...miss) > 5e-5; round++) {
    const go = [
      [1, 0],
      [0, 1],
    ].map((by) => {
      const one = minus(off(moved(now, by)), miss);
      if (hypot(...one) > 1e-9) return one;
      const back = by.map((x) => -x); // at its limit: the other way
      return minus(miss, off(moved(now, back)));
    });
    const step = least_squares(go, miss),
      most = max(...step.map(abs)),
      first = most > 12 ? 12 / most : 1;
    let better = null;
    for (let much = first; much > 0.01 * first && !better; much /= 2) {
      const next = moved(
          now,
          step.map((x) => x * much),
        ),
        still = off(next);
      if (hypot(...still) < hypot(...miss) - 1e-7) better = { next, still };
    }
    if (!better) break;
    now = better.next;
    miss = better.still;
  }
  return now;
}
const from_line = (point, line, along) => {
  const from = minus(point, line.from);
  return plus(from, along, -dot(from, along));
};
/** The wrist bends so that a point of the hand (in its own axes) comes under the pointer: a line, in those of a straight hand. */
export function reach_wrist(wrist, point, line) {
  const along = unit(line.along);
  return under_pointer(
    wrist,
    (now) => from_line(rotate(wrist_turn(now), point), line, along),
    (now, by) =>
      now.map((x, k) => (k < 2 ? clamp(x + by[k], WRIST_LIMITS[k]) : x)),
  );
}
const frame_of = ({ way, side }) => {
  let pad = cross(way, side);
  if (pad[1] < 0) pad = pad.map((x) => -x);
  return { way, side, pad };
};
/** The turn of one joint from its three angles, against the joint before it. */
function joint_turn(part, [bend, aside, roll]) {
  const { way, side, pad } = frame_of(part);
  return multiply(
    about(cross(way, pad), bend),
    multiply(about(cross(way, side), aside), about(way, roll)),
  );
}
/** The three angles of a turn. */
export function joint_angles(part, turn) {
  const { way, side, pad } = frame_of(part),
    to = rotate(turn, way),
    bend = atan2(dot(to, pad), dot(to, way)) / DEGREE,
    aside = asin(clamp(dot(to, side), [-1, 1])) / DEGREE,
    left = multiply(inverse(joint_turn(part, [bend, aside, 0])), turn);
  let roll = (2 * atan2(dot(left.slice(0, 3), way), left[3])) / DEGREE;
  if (roll > 180) roll -= 360;
  if (roll < -180) roll += 360;
  return [bend, aside, roll];
}

/** How far a finger is bent at each joint while the hand is at rest, against the line of the hand. */
export function bends_at_rest({ fingers }, name) {
  const angles = fingers[name].parts.map(
    ({ way }) => atan2(way[1], way[0]) / DEGREE,
  );
  return name === "thumb"
    ? [0, 0, 0]
    : angles.map((x, i) => x - (i ? angles[i - 1] : 0));
}

/** [least, most] for each angle of a joint (0 to 2), from rest; what a known shape needs is always allowed. */
export function limits_of(hand, name, joint, known = []) {
  const at_rest = bends_at_rest(hand, name)[joint],
    [bend, aside] = LIMITS[name === "thumb" ? "thumb" : "finger"][joint];
  return [bend.map((x) => x - at_rest), aside, [0, 0]].map(([a, b], k) => {
    const all = known.map(({ fingers }) => fingers[name][joint][k]);
    return [min(a, 0, ...all), max(b, 0, ...all)];
  });
}

const mirrored = ({ axes: [a, b, c] }) => (dot(cross(a, b), c) < 0 ? -1 : 1);
/** A turn in the axes of the hand, in those of the body, and back. */
const to_body = (hand, [x, y, z, w]) => {
  const m = mirrored(hand);
  return [
    ...[0, 1, 2].map(
      (k) =>
        m * (x * hand.axes[0][k] + y * hand.axes[1][k] + z * hand.axes[2][k]),
    ),
    w,
  ];
};
const to_hand = (hand, [x, y, z, w]) => [
  ...hand.axes.map((axis) => mirrored(hand) * dot(axis, [x, y, z])),
  w,
];

/** A shape from the turns that the kit knows by a name: `hand.known(name)`. */
export function shape_of_known(hand, turns) {
  const own = new Map(turns);
  return {
    wrist: [0, 0, 0],
    fingers: Object.fromEntries(
      DIGITS.map((name) => {
        const { joints, parts } = hand.fingers[name];
        return [
          name,
          parts.map((part, i) =>
            joint_angles(
              part,
              to_hand(hand, own.get(joints[i]) ?? [0, 0, 0, 1]),
            ),
          ),
        ];
      }),
    ),
  };
}

/** Where a finger is: its three joints and its tip, and how each part has turned in all. */
export function place_finger({ fingers }, name, angles) {
  const { places, parts } = fingers[name],
    points = [places[0]],
    turns = [];
  let all = [0, 0, 0, 1];
  parts.forEach((part, i) => {
    all = multiply(all, joint_turn(part, angles[i]));
    turns.push(all);
    points.push(plus(points[i], rotate(all, minus(places[i + 1], places[i]))));
  });
  return { points, turns };
}

/** The axes about which one joint turns, where it is now: { at, bend, aside }. */
export function axes_of(hand, name, angles, joint) {
  const { points, turns } = place_finger(hand, name, angles),
    { way, side, pad } = frame_of(hand.fingers[name].parts[joint]),
    above = joint ? turns[joint - 1] : [0, 0, 0, 1],
    bent = multiply(above, about(cross(way, pad), angles[joint][0]));
  return {
    at: points[joint],
    bend: rotate(above, cross(way, pad)),
    aside: rotate(bent, cross(way, side)),
  };
}

// The hinges of the middle and the end joint are a little askew, so that a finger curves inward as it closes; here how they stand
// in the fist of the kit. Straight, there is nothing of it left.
const FIST = {
  index: [
    [97.2, 6.3, -7.2],
    [45.6, 5.2, -2.2],
  ],
  middle: [
    [97, 12.7, -14.3],
    [42.7, 11.5, -4.5],
  ],
  ring: [
    [97.1, 17.1, -19.4],
    [49.5, 13.7, -6.3],
  ],
  pinky: [
    [92.5, 32.2, -33.6],
    [52.1, 25.6, -12.7],
  ],
};
const HINGE_FROM = -40,
  HINGE_STEP = 2,
  hinges = new WeakMap();
/** [aside, roll] that go with a bend by the hinge of a joint. */
function by_hinge(hand, name, joint, bend) {
  const part = hand.fingers[name].parts[joint];
  if (!hinges.has(part)) {
    const [x, y, z] = joint_turn(part, FIST[name][joint - 1]),
      axis = unit([x, y, z]);
    hinges.set(
      part,
      Array.from({ length: 96 }, (_, i) =>
        joint_angles(part, about(axis, HINGE_FROM + i * HINGE_STEP)),
      ),
    );
  }
  const all = hinges.get(part);
  let i = 1;
  while (i < all.length - 1 && all[i][0] < bend) i++;
  const [a, b] = [all[i - 1], all[i]],
    t = clamp((bend - a[0]) / (b[0] - a[0]), [0, 1]);
  return [1, 2].map((k) => a[k] + (b[k] - a[k]) * t);
}
/**
 * One joint of a finger bent to so many degrees. What it is turned aside by its hinge goes with that: more as it closes, nothing
 * when it is straight. A finger that was bent without it stays so until it has been straight.
 */
export function bend_to(hand, name, angles, joint, bend) {
  const next = angles.map((each) => [...each]);
  next[joint][0] = bend;
  if (!joint || name === "thumb") return next;
  const was = by_hinge(hand, name, joint, angles[joint][0])[0],
    share = abs(was) > 2 ? clamp(angles[joint][1] / was, [0, 1]) : 1,
    [aside, roll] = by_hinge(hand, name, joint, bend);
  next[joint][1] = share * aside || 0;
  next[joint][2] = share * roll || 0;
  return next;
}
/** The angles of a finger that points straight up, along the hand. */
export function straight_up(hand, name) {
  let above = [0, 0, 0, 1];
  return hand.fingers[name].parts.map((part, joint) => {
    const { way, side, pad } = frame_of(part),
      to = rotate(inverse(above), [1, 0, 0]),
      limits = LIMITS.finger[joint][0].map(
        (x) => x - bends_at_rest(hand, name)[joint],
      ),
      angles = [
        clamp(atan2(dot(to, pad), dot(to, way)) / DEGREE, limits),
        asin(clamp(dot(to, side), [-1, 1])) / DEGREE,
        0,
      ];
    above = multiply(above, joint_turn(part, angles));
    return angles;
  });
}

/** The same angles, one of them another. */
export function turned_to(hand, name, angles, joint, angle, to) {
  if (!angle) return bend_to(hand, name, angles, joint, to);
  const next = angles.map((each) => [...each]);
  next[joint][angle] = to;
  return next;
}

// What moves when a point of a finger is pulled, as [joint, angle, share]: the end joint goes along with the middle one.
const PULLED = {
  finger: [
    [[0, 0, 1]],
    [[0, 1, 1]],
    [
      [1, 0, 1],
      [2, 0, 0.6],
    ],
  ],
  thumb: [
    [[0, 0, 1]],
    [[0, 1, 1]],
    [
      [1, 1, 1],
      [2, 1, 0.7],
    ],
  ],
};
/**
 * The angles with which a finger comes as near as it can to a line of sight: { from, along }. `point`: what is pulled, 1 and 2 the
 * joints, 3 the tip. Each joint gives way a little, none more than it must. `keep`: the first joint's bend stays as it is.
 */
export function reach(
  hand,
  name,
  angles,
  point,
  line,
  known = [],
  keep = false,
) {
  const kind = name === "thumb" ? "thumb" : "finger",
    limits = [0, 1, 2].map((joint) => limits_of(hand, name, joint, known)),
    moves = PULLED[kind].slice(keep ? 1 : 0, point === 1 ? 2 : 3),
    along = unit(line.along);
  const off = (now) => {
    const from = minus(place_finger(hand, name, now).points[point], line.from);
    return plus(from, along, -dot(from, along));
  };
  const moved = (now, i, by) => {
    let next = now;
    for (const [joint, angle, share] of moves[i])
      next = turned_to(
        hand,
        name,
        next,
        joint,
        angle,
        clamp(next[joint][angle] + by * share, limits[joint][angle]),
      );
    return next;
  };
  let now = angles.map((joint) => [...joint]),
    miss = off(now);
  for (let round = 0; round < 24 && hypot(...miss) > 5e-5; round++) {
    // how the point goes with each of them, by a degree
    const go = moves.map((_, i) => {
      const there = off(moved(now, i, 1)),
        one = minus(there, miss);
      // at its limit: the other way
      return hypot(...one) > 1e-9 ? one : minus(miss, off(moved(now, i, -1)));
    });
    const step = least_squares(go, miss);
    let better = null;
    // too far a step can lead away: then a shorter one
    const most = max(...step.map(abs)),
      first = most > 12 ? 12 / most : 1;
    for (let much = first; much > 0.01 * first && !better; much /= 2) {
      let next = now;
      step.forEach((by, i) => {
        next = moved(next, i, much * by);
      });
      const still = off(next);
      if (hypot(...still) < hypot(...miss) - 1e-7) better = { next, still };
    }
    if (!better) break;
    now = better.next;
    miss = better.still;
  }
  return now;
}
/** x with |go · x + miss| small and x small: (GᵀG + e) x = -Gᵀ miss. */
function least_squares(go, miss) {
  const n = go.length,
    rows = go.map((a, i) => [
      ...go.map((b, k) => dot(a, b) + (i === k ? 2e-9 : 0)),
      -dot(a, miss),
    ]);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < n; k++) {
      if (k === i) continue;
      const by = rows[k][i] / rows[i][i];
      for (let c = i; c <= n; c++) rows[k][c] -= by * rows[i][c];
    }
  return rows.map((row, i) => row[n] / row[i]);
}

// -- touch
const SOFT = 0.0012; // metres by which skin gives way
const FREE_FROM = 0.5; // of the first bone of a finger
const thickness = ({ wide, thick }) => 0.92 * min(wide, thick);

/** How near two straight pieces come to each other. */
export function gap_between(a, b, c, d) {
  const u = minus(b, a),
    v = minus(d, c),
    w = minus(a, c),
    uu = dot(u, u),
    uv = dot(u, v),
    vv = dot(v, v),
    uw = dot(u, w),
    vw = dot(v, w),
    D = uu * vv - uv * uv;
  let s = D > 1e-12 ? clamp((uv * vw - vv * uw) / D, [0, 1]) : 0;
  const t = clamp((uv * s + vw) / vv, [0, 1]);
  s = clamp((uv * t - uw) / uu, [0, 1]);
  return hypot(...minus(plus(a, u, s), plus(c, v, t)));
}

/**
 * The pieces of a finger that can meet something, as [from, to, thickness]. Of the first bone only what is free of the
 * hand: of a finger its outer half, of the thumb nothing.
 */
function free_pieces(hand, name, angles) {
  const { points } = place_finger(hand, name, angles);
  return hand.fingers[name].parts.flatMap((part, i) => {
    if (!i && name === "thumb") return [];
    const [a, b] = [points[i], points[i + 1]],
      own = thickness(part),
      // a rod has a round end: the last one ends that much before the fingertip
      end = i < 2 ? b : plus(b, unit(minus(b, a)), -own);
    return [[i ? a : plus(a, minus(b, a), FREE_FROM), end, own]];
  });
}
const PALM_AROUND = 0.014; // metres in which the palm is looked at
const PALM_SOFT = 0.004; // the flesh of the palm gives way more than that of a finger
const PALM_OWN = 0.3; // points that go along with the thumb by more than this are not palm but thumb
/** How high the palm is under a point, or null beside the hand. */
function palm_under({ palm }, [x, , z]) {
  let all = 0,
    high = 0,
    count = 0;
  for (const [p, thumb] of palm) {
    if (p[1] < 0.003 || thumb > PALM_OWN) continue;
    const near = 1 - hypot(p[0] - x, p[2] - z) / PALM_AROUND;
    if (near <= 0) continue;
    count++;
    all += near * near;
    high += near * near * p[1];
  }
  return count > 2 ? high / all : null;
}
/** How deep the end of the thumb is in the palm, which it can reach from beside the hand and so from behind too. */
function thumb_in_palm(hand, [from, to, own]) {
  let deep = 0;
  for (const t of [0.3, 0.65, 1]) {
    const at = plus(from, minus(to, from), t),
      high = palm_under(hand, at);
    if (high !== null) deep = max(deep, high + own - at[1] - PALM_SOFT);
  }
  return deep;
}
/** How deep one finger, or only its end, is in the others and in the palm, in metres; 0: it only touches. */
export function depth_of(hand, name, fingers, only_end = false) {
  const pieces = free_pieces(hand, name, fingers[name]),
    mine = only_end ? pieces.slice(-1) : pieces;
  let deep = 0;
  for (const other of DIGITS) {
    if (other === name) continue;
    for (const [c, d, theirs] of free_pieces(hand, other, fingers[other]))
      for (const [a, b, own] of mine)
        deep = max(deep, own + theirs - gap_between(a, b, c, d) - SOFT);
  }
  // of the palm only the end of the finger: the flesh below the knuckles folds away
  const [from, to, own] = mine.at(-1);
  if (name === "thumb") deep = max(deep, thumb_in_palm(hand, mine.at(-1)));
  else
    for (const [p] of hand.palm) {
      if (p[1] < 0.003) continue;
      const gap = gap_between(from, to, p, plus(p, [0, 1e-5, 0]));
      deep = max(deep, own - gap - SOFT);
    }
  return deep;
}

/** The way from one position of a finger to another, as far as nothing is in the way. */
export function until_touch(hand, name, fingers, to) {
  const from = fingers[name],
    at = (t) =>
      from.map((joint, i) => joint.map((x, k) => x + (to[i][k] - x) * t)),
    deep = (t) => depth_of(hand, name, { ...fingers, [name]: at(t) }),
    allowed = max(0, deep(0)) + 1e-5; // what is in each other already may come out
  const far = max(
      ...from.flatMap((j, i) => j.map((x, k) => abs(x - to[i][k]))),
    ),
    steps = max(1, Math.ceil(far / 4));
  let free = 0;
  for (let i = 1; i <= steps; i++) {
    if (deep(i / steps) <= allowed) {
      free = i / steps;
      continue;
    }
    let shut = i / steps;
    for (let k = 0; k < 6; k++) {
      const middle = (free + shut) / 2;
      if (deep(middle) <= allowed) free = middle;
      else shut = middle;
    }
    break;
  }
  return at(free);
}

/** Whether a finger could be there: in nothing, or no deeper than it is now. */
const is_free = (hand, name, fingers, angles) =>
  depth_of(hand, name, { ...fingers, [name]: angles }) <=
  max(0, depth_of(hand, name, fingers)) + 1e-5;

// Degrees by which the first and the middle joint are tried otherwise, the smallest change first. `crook`: the thumb's
// middle joint gives way backwards or forwards and its end joint makes up for it.
const OTHERWISE = [0, 5, -5, 10, -10, 16, -16, 23, -23, 31, -31, 40, -40]
  .flatMap((by) => [0, 20, -20, 40, -40].map((mid) => [by, mid]))
  .flatMap((both) => [0, -15, 15, -28].map((crook) => [...both, crook]))
  .slice(1)
  .sort((a, b) => hypot(...a) - hypot(...b));
/**
 * Where a finger goes that is pulled: to where it is wanted, if there is room for it, whatever lies on the way, as a thumb
 * slips in under the fingers. If there is none, nearer to the viewer or farther from him on the same line of sight; and if
 * there is none there either, as far as it can (`slide_to`).
 */
export function pull_to(hand, name, fingers, point, line, known = []) {
  const to = reach(hand, name, fingers[name], point, line, known);
  if (is_free(hand, name, fingers, to)) return to;
  const along = unit(line.along),
    k = name === "thumb" ? 1 : 0, // the angle in which the middle joint is pulled
    first = limits_of(hand, name, 0, known)[0],
    second = limits_of(hand, name, 1, known)[k];
  const crooked = [1, 2].map((i) => limits_of(hand, name, i, known)[0]);
  for (const [by, mid, crook] of OTHERWISE) {
    if (crook && name !== "thumb") continue;
    let from = to.map((joint) => [...joint]);
    from[0][0] += by;
    if (mid) from = turned_to(hand, name, from, 1, k, from[1][k] + mid);
    if (crook) {
      from[1][0] = clamp(from[1][0] + crook, crooked[0]);
      from[2][0] = clamp(from[2][0] - crook, crooked[1]);
    }
    if (from[0][0] < first[0] || from[0][0] > first[1]) continue;
    if (from[1][k] < second[0] || from[1][k] > second[1]) continue;
    const other = reach(hand, name, from, point, line, known, true),
      off = minus(place_finger(hand, name, other).points[point], line.from);
    if (hypot(...plus(off, along, -dot(off, along))) > 0.002) continue;
    if (is_free(hand, name, fingers, other)) return other;
  }
  return slide_to(hand, name, fingers, to);
}

const NEAR = 0.004; // metres
/** The end of a finger that has come close to something comes to lie on it, by the turn that moves it least. */
export function lie_on(hand, name, fingers, known = []) {
  const from = fingers[name],
    tip = (angles) => place_finger(hand, name, angles).points[3],
    with_it = (angles) => ({ ...fingers, [name]: angles }),
    allowed = depth_of(hand, name, fingers) + 1e-5,
    touches = (angles) => depth_of(hand, name, with_it(angles), true) > 1e-6;
  if (touches(from)) return from;
  let best = null;
  for (const move of PULLED[name === "thumb" ? "thumb" : "finger"])
    for (const way of [1, -1]) {
      const turned = (by) => {
        let next = from;
        for (const [joint, angle, share] of by ? move : [])
          next = turned_to(
            hand,
            name,
            next,
            joint,
            angle,
            clamp(
              next[joint][angle] + way * by * share,
              limits_of(hand, name, joint, known)[angle],
            ),
          );
        return next;
      };
      const far = (by) => hypot(...minus(tip(turned(by)), tip(from)));
      let free = 0,
        most = 0;
      while (most < 12 && far(most) < NEAR && !touches(turned(most))) {
        free = most;
        most += 0.5;
      }
      if (!touches(turned(most))) continue;
      for (let i = 0; i < 8; i++) {
        const middle = (free + most) / 2;
        if (touches(turned(middle))) most = middle;
        else free = middle;
      }
      const next = turned(most);
      if (depth_of(hand, name, with_it(next)) > allowed + 2e-5) continue;
      if (!best || far(most) < best.far) best = { next, far: far(most) };
    }
  return best?.next ?? from;
}

/** The same, but what is stopped slides along what it meets: each joint goes on by itself as far as it can. */
export function slide_to(hand, name, fingers, to) {
  let now = until_touch(hand, name, fingers, to);
  to.forEach((joint, i) =>
    joint.forEach((x, k) => {
      if (abs(x - now[i][k]) < 0.05) return;
      const next = now.map((angles) => [...angles]);
      next[i][k] = x;
      now = until_touch(hand, name, { ...fingers, [name]: now }, next);
    }),
  );
  return now;
}

/**
 * The middle of what a forearm can turn, in degrees from a palm to the reader: a turn is reckoned from there, so that the skin goes round the way an
 * arm does and never the long way.
 */
const FOREARM = 80;
/** Puts a shape into a pose of a docent whose arm is raised to sign; `lean`: what `raise_to_sign` answered. Changes its turns. */
export function pose_hand(
  body,
  side,
  { fingers, wrist },
  turns,
  lean = [0, 0, 0, 1],
) {
  const hand = body.hands[side],
    put = (joint, own, from) => {
      const rest = body.rest[joint];
      turns[joint] = multiply(
        from,
        multiply(inverse(rest), multiply(own, rest)),
      );
    };
  for (const name of DIGITS)
    hand.fingers[name].parts.forEach((part, i) => {
      const joint = hand.fingers[name].joints[i];
      put(
        joint,
        to_body(hand, joint_turn(part, fingers[name][i])),
        body.rest_turn[joint],
      );
    });
  const joint = body.joint[`hand_${side}`],
    twist = body.joint[`lowerarm_twist_01_${side}`],
    own = wrist_turn(wrist),
    // what the forearm really turns: the hand seen from it
    turned = wrist_of(multiply(inverse(lean), own), FOREARM)[2];
  put(joint, to_body(hand, own), turns[joint]);
  if (twist === undefined) return;
  // the turn is shared out between elbow and wrist, half of it at the elbow: all of it at the wrist would wring the skin thin there
  put(twist, to_body(hand, about([1, 0, 0], turned * 0.75)), turns[twist]);
  const lower = body.joint[`lowerarm_${side}`],
    bone = body.head[joint].map((x, k) => x - body.head[lower][k]),
    long = hypot(...bone),
    along = rotate(
      inverse(body.rest[lower]),
      bone.map((x) => x / long),
    ),
    roll = about(along, (side === "r" ? turned : -turned) * 0.5);
  turns[lower] = multiply(turns[lower], roll);
  // hand and twist stay as they were
  for (const child of [joint, twist])
    turns[child] = multiply(inverse(roll), turns[child]);
}

const ARM = ["clavicle", "upperarm", "lowerarm", "lowerarm_twist_01", "hand"];
/** The arms of a pose change places: what the right one did, the left one does, as in a mirror. Changes its turns. */
export function swap_arms(body, turns) {
  const changes = ["r", "l"].map((side) =>
    ARM.map((name) => {
      const j = body.joint[`${name}_${side}`],
        rest = body.rest[j],
        [x, y, z, w] = multiply(
          rest,
          multiply(
            multiply(inverse(body.rest_turn[j]), turns[j]),
            inverse(rest),
          ),
        );
      return [x, -y, -z, w];
    }),
  );
  ["l", "r"].forEach((side, i) =>
    ARM.forEach((name, k) => {
      const j = body.joint[`${name}_${side}`],
        rest = body.rest[j];
      turns[j] = multiply(
        body.rest_turn[j],
        multiply(inverse(rest), multiply(changes[i][k], rest)),
      );
    }),
  );
}

const round = (x) => Math.round(x * 10) / 10 || 0;
/** As it is kept: whole tenths of a degree, hundredths of a second. */
export const rounded = ({ fingers, wrist, arm, motion }) => ({
  wrist: wrist.map(round),
  ...(arm?.some(round) && { arm: arm.map(round) }),
  fingers: Object.fromEntries(
    DIGITS.map((name) => [name, fingers[name].map((j) => j.map(round))]),
  ),
  ...(motion && {
    motion: {
      finger: motion.finger,
      positions: motion.positions.map((each) => ({
        at: Math.round(each.at * 100) / 100,
        wrist: each.wrist.map(round),
        arm: each.arm.map(round),
        stop: !!each.stop,
      })),
    },
  }),
});
const numbers = (list, count) =>
  Array.isArray(list) && list.length === count && list.every(Number.isFinite);
const is_motion = (motion) =>
  DIGITS.includes(motion?.finger) &&
  Array.isArray(motion.positions) &&
  motion.positions.length > 0 &&
  motion.positions.every(
    ({ at, wrist, arm }, i, all) =>
      at > (i ? all[i - 1].at : 0) && numbers(wrist, 3) && numbers(arm, 3),
  );
/** Whether something kept earlier is a shape at all. */
export const is_shape = (value) =>
  Array.isArray(value?.wrist) &&
  value.wrist.length === 3 &&
  value.wrist.every(Number.isFinite) &&
  (value.arm === undefined || numbers(value.arm, 3)) &&
  (value.motion === undefined || is_motion(value.motion)) &&
  DIGITS.every(
    (name) =>
      value.fingers?.[name]?.length === 3 &&
      value.fingers[name].every(
        (joint) => joint?.length === 3 && joint.every(Number.isFinite),
      ),
  );
