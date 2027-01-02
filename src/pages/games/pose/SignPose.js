/**
 * Signs of the upper body: how one is kept, and what it makes of a docent at a moment. Pure numbers, no three.js and no page.
 *
 *   { left, face, movement, turned, positions: [{ at, stop, r, l, head, trunk }] }
 *
 * `left`: what the left hand does: "none" (it hangs), "mirror" (as the right one, mirrored) or "own" (`l` in every position).
 * A hand: { shape, near, arm, wrist }. `shape`: the name of a shape of the hand, such as a letter. `near`: a spot of the docent's own
 * body from which its place is counted, so that a hand at the chin is at the chin of every docent, whatever its size; `arm`: how far
 * the wrist is from there, [out, up, ahead] in centimetres of an average docent; `wrist`: as in a letter (HandPose.js).
 * `head`, `trunk`: degrees [down, to its left, tipped to its left]. `face`: an expression by name. `at`, `stop`: as in a letter that moves.
 * `movement`: a movement of the species by name, or null: hair, ears and bearing come from it, and the hands are laid over it. Without
 * positions the sign is that movement and nothing else. It is named and never copied, so a better movement is a better sign.
 * `turned`: degrees by which the docent turns round on the spot to its left for the sign; 180: its back is to the reader.
 */
import {
  chain,
  inverse,
  moment_of,
  multiply,
  pose_at,
  rotate,
  values_at,
} from "../population/KitMovement.js";
import { through } from "./HandMotion.js";
import {
  DIGITS,
  REST,
  pose_hand,
  straight_up,
  wrist_of,
  wrist_turn,
} from "./HandPose.js";
import {
  centimetre_of,
  from_character,
  raise_to_sign,
  reachable,
  to_character,
  to_hand_from_shoulder,
  unit,
} from "./SigningArm.js";

const { PI, abs, cos, max, min, sin, sqrt } = Math;
export const SPOTS = ["free", "heart", "chin", "brow", "belly", "palm"];
export const LEFT = ["none", "mirror", "own"];
export const SIGN_ARM = [
  [-40, 40],
  [-40, 40],
  [-15, 45],
];
export const SIGN_WRIST = [
  [-180, 180],
  [-180, 180],
  [-180, 180],
];
export const SIGN_HEAD = [
  [-25, 35],
  [-50, 50],
  [-25, 25],
];
export const SIGN_TRUNK = [
  [-10, 30],
  [-30, 30],
  [-15, 15],
];
export const LEAD = 0.4; // seconds in which the hands come up, and go down again
export const HOLD = 0.35; // that it stays at its end
const BACK = [
  ["spine_01", 0.3],
  ["spine_02", 0.3],
  ["spine_03", 0.4],
];
const NECK = [
  ["neck_01", 0.4],
  ["head", 0.6],
];
const ROOT = "Root"; // it stands on the spot, and turns with everything
const IN_PALM = [0.055, 0.012, 0]; // from the wrist, in the axes of the hand

export const BLANK_HAND = Object.freeze({
  shape: "flat",
  near: "free",
  arm: Object.freeze([0, 0, 0]),
  wrist: Object.freeze([0, 0, 0]),
});
export const BLANK_POSE = Object.freeze({
  left: "none",
  face: null,
  movement: null,
  turned: 0,
  positions: Object.freeze([
    Object.freeze({
      at: 0,
      stop: true,
      r: BLANK_HAND,
      head: Object.freeze([0, 0, 0]),
      trunk: Object.freeze([0, 0, 0]),
    }),
  ]),
});

/** Shapes that no letter is: a flat hand, its fingers together or spread. */
export function plain_shapes(hand) {
  const fingers = (spread) => ({
    ...REST.fingers,
    ...Object.fromEntries(
      DIGITS.slice(1).map((name, i) => {
        const [first, ...others] = straight_up(hand, name);
        return [name, [[first[0], first[1] + spread[i], first[2]], ...others]];
      }),
    ),
  });
  return {
    rest: REST,
    flat: { ...REST, fingers: fingers([0, 0, 0, 0]) },
    spread: { ...REST, fingers: fingers([9, 3, -4, -11]) },
  };
}

/** Ways in which fingers point and a palm faces: [up, to the reader, to the other side of the body]. */
export const WAYS = {
  up: [1, 0, 0],
  down: [-1, 0, 0],
  reader: [0, 1, 0],
  self: [0, -1, 0],
  inward: [0, 0, 1],
  outward: [0, 0, -1],
};
const dot = (a, b) => a.reduce((sum, x, k) => sum + x * b[k], 0);
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** The `wrist` of a hand whose fingers point one way and whose palm faces another; null if it would have to face along the fingers. */
export function wrist_for(fingers, palm) {
  const f = unit(fingers),
    along = dot(palm, f),
    flat = palm.map((x, k) => x - f[k] * along);
  if (dot(flat, flat) < 1e-9) return null;
  const p = unit(flat),
    // the turn that brings the axes of an upright hand there
    [m00, m10, m20, m01, m11, m21, m02, m12, m22] = [
      ...f,
      ...p,
      ...cross(f, p),
    ],
    turns = [
      [m21 - m12, m02 - m20, m10 - m01, 1 + m00 + m11 + m22],
      [1 + m00 - m11 - m22, m01 + m10, m02 + m20, m21 - m12],
      [m01 + m10, 1 - m00 + m11 - m22, m12 + m21, m02 - m20],
      [m02 + m20, m12 + m21, 1 - m00 - m11 + m22, m10 - m01],
    ],
    best = turns.reduce((a, b) => (dot(b, b) > dot(a, a) ? b : a)),
    long = sqrt(dot(best, best));
  return wrist_of(best.map((x) => x / long)).map(
    (x) => Math.round(x * 10) / 10 || 0,
  );
}
/** Which of `WAYS` the fingers and the palm of a hand come nearest to. */
export function ways_of(wrist) {
  const turn = wrist_turn(wrist),
    nearest = (v) =>
      Object.keys(WAYS).reduce((a, b) =>
        dot(WAYS[b], v) > dot(WAYS[a], v) + 1e-6 ? b : a,
      );
  return {
    fingers: nearest(rotate(turn, [1, 0, 0])),
    palm: nearest(rotate(turn, [0, 1, 0])),
  };
}

const minus = (a, b) => a.map((x, k) => x - b[k]);
const plus = (a, b) => a.map((x, k) => x + b[k]);
const about = (axis, degrees) => {
  const half = (degrees * PI) / 360;
  return [...axis.map((x) => x * sin(half)), cos(half)];
};
/** [down, to its left, tipped to its left] as one turn in the space of the character. */
const bow = ([down, turned, tipped], share) =>
  multiply(
    about([0, 0, 1], turned * share),
    multiply(about([0, 1, 0], tipped * share), about([1, 0, 0], down * share)),
  );
function bend(body, { turns, places }, joints, angles) {
  if (!angles.some(Boolean)) return;
  for (const [name, share] of joints) {
    const joint = body.joint[name],
      above = chain(body, turns, places, body.parent[joint]).q;
    turns[joint] = multiply(
      inverse(above),
      multiply(bow(angles, share), multiply(above, turns[joint])),
    );
  }
}

/**
 * The spots of a docent, from its own skin and cloth at rest: { chin: { joint, at } }, `at` as that joint sees it. `surfaces`: lists of
 * places, [x, y, z, x, …], in the space of the character.
 */
export function spots_of(body, surfaces) {
  const at = (name) => body.head[body.joint[name]],
    size = at("neck_01")[2] / 0.94; // of a docent of average size
  const front = (x0, z0) => {
    let y = Infinity;
    for (const list of surfaces)
      for (let i = 0; i < list.length; i += 3)
        if (
          abs(list[i] - x0) < 0.02 * size &&
          abs(list[i + 2] - z0) < 0.012 * size &&
          list[i + 1] < y
        )
          y = list[i + 1];
    return y === Infinity ? -0.08 * size : y;
  };
  const spot = (name, x, z) => {
    const joint = body.joint[name],
      place = [x, front(x, z), z];
    return {
      joint,
      at: rotate(inverse(body.rest[joint]), minus(place, body.head[joint])),
    };
  };
  return {
    chin: spot("head", 0, at("neck_01")[2] + 0.055 * size),
    brow: spot("head", 0, at("eye_l")[2] + 0.05 * size),
    heart: spot("spine_03", 0.03 * size, at("clavicle_l")[2] - 0.09 * size),
    belly: spot("spine_01", 0, at("pelvis")[2] + 0.07 * size),
  };
}

const shut = ({ values }) => values.eyeBlinkLeft ?? 0;
const hand_of = (pose, position, side) =>
  side === "r"
    ? position.r
    : pose.left === "own"
      ? position.l
      : pose.left === "mirror"
        ? { ...position.r, near: free_of_palm(position.r.near) }
        : null;
const free_of_palm = (near) => (near === "palm" ? "free" : near);
/** From the axes of an upright hand, its palm to the reader, to the space of the character. */
const hand_to_character = (side, [along, palm, thumb]) => [
  side === "r" ? thumb : -thumb,
  -palm,
  along,
];

/**
 * What a sign makes of one docent: { seconds, at(seconds), play(seconds), long }. `base`: a pose at ease, { turns, places, values,
 * holds }; `shapes`: shapes of the hand by name; `spots`: of `spots_of`; `face`: its expression as [[value, amount]]. `at`: a moment of the
 * sign itself; `play`: with the hands coming up before it and going down after it, `long` in all. `movement`: the one the sign names, if
 * it does, ready to play; it begins as the hands begin to come up. `rest`: a movement in which it stands meanwhile, if it names none, so
 * that it is alive beneath the sign; `alive`: seconds that run on while the sign is played over and over. `manner`: a movement from which only
 * face, hair and swatch are taken, where the sign has a body of its own: what the hair of the sign does goes first.
 */
export function prepare_sign(
  body,
  base,
  pose,
  { shapes, spots, face = [], movement = null, rest = null, manner = null },
) {
  const { positions } = pose,
    moves = movement ? (movement.frames - 1) / movement.fps : 0,
    /** What the hands are laid over, so many seconds after the beginning. */
    beneath = (moment, alive = moment) =>
      movement
        ? pose_at(body, movement, min(moves, max(0, moment)), max(0, moment))
        : rest
          ? pose_at(body, rest, moment_of(rest, max(0, alive)))
          : base;
  const turn = pose.turned ?? 0;
  /** Turned round by this share of the way. */
  const round = (now, share) => {
    const root = body.joint[ROOT];
    if (turn && share > 0 && root !== undefined)
      now.turns = now.turns.map((q, j) =>
        j === root ? multiply(about([0, 0, 1], turn * share), q) : q,
      );
    return now;
  };
  const wearing = (now, worn, moment) => {
    now.values = { ...now.values };
    if (manner) qualify(now.values, values_at(manner, max(0, moment)));
    for (const [name, amount] of face)
      now.values[name] = max(now.values[name] ?? 0, amount * worn);
    return now;
  };
  if (!positions.length) {
    const [a, b] = movement?.hold ?? [0, 2 * moves * (movement?.fps ?? 0)],
      fps = movement?.fps ?? 1,
      // at its height, and not in the middle of a blink
      held = [0, -8, 8, -14, 14]
        .map((by) => min(b, max(a, (a + b) / 2 + by)) / fps)
        .reduce((best, t) =>
          shut(beneath(t)) < shut(beneath(best)) ? t : best,
        );
    return {
      seconds: moves,
      long: moves,
      at: () => round(wearing({ ...beneath(held) }, 1, held), 1), // as it is at its height
      play: (moment) => {
        const share = (to, from) =>
          smooth(min(1, max(0, moment / to), max(0, (moves - moment) / from)));
        return round(
          wearing({ ...beneath(moment) }, share(LEAD, LEAD), moment),
          movement?.hold ? share(a / fps, moves - b / fps) : share(LEAD, LEAD),
        );
      },
    };
  }
  const sides = ["r", "l"].filter((side) => hand_of(pose, positions[0], side)),
    seconds = positions.at(-1).at;
  const posture = ({ head, trunk }, under) => {
    const now = { ...under, turns: [...under.turns] };
    bend(body, now, BACK, trunk);
    bend(body, now, NECK, head);
    return now;
  };
  /** From the shoulder to the wrist of a hand, in the space of the character. */
  function way_to(now, position, side) {
    const hand = hand_of(pose, position, side),
      joint = (name) =>
        chain(body, now.turns, now.places, body.joint[`${name}_${side}`]).p,
      size = centimetre_of(body, side);
    if (hand.near === "free" || (hand.near === "palm" && side === "l"))
      return to_hand_from_shoulder(body, side, hand.arm);
    const off = to_character(
      side,
      hand.arm.map((x) => x * size),
    );
    if (hand.near === "palm") {
      const other = hand_of(pose, position, "l");
      if (!other) return to_hand_from_shoulder(body, side, hand.arm);
      const wrist = plus(
          chain(body, now.turns, now.places, body.joint.upperarm_l).p,
          reachable(body, "l", way_to(now, position, "l")),
        ),
        palm = hand_to_character("l", rotate(wrist_turn(other.wrist), IN_PALM));
      return minus(plus(plus(wrist, palm), off), joint("upperarm"));
    }
    const { joint: bone, at } = spots[hand.near],
      { p, q } = chain(body, now.turns, now.places, bone);
    return minus(plus(plus(p, rotate(q, at)), off), joint("upperarm"));
  }
  // a hand turns by the shortest way from one position to the next
  const turned = Object.fromEntries(
    sides.map((side) => {
      const list = positions.map((position) =>
        wrist_turn(hand_of(pose, position, side).wrist),
      );
      for (let i = 1; i < list.length; i++)
        if (dot(list[i], list[i - 1]) < 0) list[i] = list[i].map((x) => -x);
      return [side, list];
    }),
  );
  const numbers = positions.map((position, i) => {
    const now = posture(position, beneath(position.at + LEAD));
    return [
      ...position.head,
      ...position.trunk,
      ...sides.flatMap((side) => {
        const { shape, wrist } = hand_of(pose, position, side),
          { fingers } = shapes[shape] ?? REST;
        return [
          ...reachable(body, side, way_to(now, position, side)),
          ...wrist,
          ...turned[side][i],
          ...DIGITS.flatMap((name) => fingers[name].flat()),
        ];
      }),
    ];
  });
  function at(moment, worn = 1, under = beneath(moment + LEAD)) {
    const n = through(positions, numbers, moment),
      now = posture({ head: n.slice(0, 3), trunk: n.slice(3, 6) }, under);
    sides.forEach((side, i) => {
      const from = 6 + i * 55,
        way = n.slice(from, from + 3),
        turn = n.slice(from + 6, from + 10),
        long = sqrt(dot(turn, turn)) || 1,
        wrist = wrist_of(
          turn.map((x) => x / long),
          n[from + 5],
        ),
        angles = n.slice(from + 10, from + 55),
        fingers = Object.fromEntries(
          DIGITS.map((name, d) => [
            name,
            [0, 1, 2].map((j) =>
              angles.slice(d * 9 + j * 3, d * 9 + j * 3 + 3),
            ),
          ]),
        );
      const lean = raise_to_sign(body, side, now, null, way);
      pose_hand(body, side, { fingers, wrist }, now.turns, lean);
    });
    return wearing(now, worn, moment + LEAD);
  }
  const mine = LEAD + seconds + HOLD + LEAD, // of the hands
    long = seconds_of_sign(pose, movement);
  return {
    seconds,
    long,
    at: (moment) => round(at(moment), 1),
    play(moment, alive = moment) {
      const share = smooth(
        min(1, max(0, moment / LEAD), max(0, (mine - moment) / LEAD)),
      );
      const under = beneath(moment, alive),
        now = at(moment - LEAD, share, under);
      if (share < 1)
        now.turns = now.turns.map((q, i) => between(under.turns[i], q, share));
      return round(now, share);
    },
  };
}
/** Adds how something is said to what is said: of two amounts the greater, but hair that the sign itself moves is left to it. */
function qualify(values, manner) {
  const own = Object.keys(values).some((name) => name.startsWith("hair"));
  for (const [name, amount] of Object.entries(manner))
    if (!own || !name.startsWith("hair"))
      values[name] = max(values[name] ?? 0, amount);
}
/** How long it takes, from standing at ease to standing at ease again; the same for every docent. */
export function seconds_of_sign({ positions }, movement = null) {
  const moves = movement ? (movement.frames - 1) / movement.fps : 0;
  return positions.length
    ? max(LEAD + positions.at(-1).at + HOLD + LEAD, moves)
    : moves;
}
const smooth = (t) => t * t * (3 - 2 * t);
function between(a, b, t) {
  const same = a.reduce((sum, x, k) => sum + x * b[k], 0) < 0 ? -1 : 1,
    q = a.map((x, k) => x * (1 - t) + same * b[k] * t),
    long = sqrt(q.reduce((sum, x) => sum + x * x, 0)) || 1;
  return q.map((x) => x / long);
}

// -- changing it; every one of these gives a new sign
const at_position = (pose, i, change) => ({
  ...pose,
  positions: pose.positions.map((each, k) => (k === i ? change(each) : each)),
});
export const with_hand = (pose, i, side, change) =>
  at_position(pose, i, (each) => ({
    ...each,
    [side]: { ...each[side], ...change },
  }));
export const with_body = (pose, i, change) =>
  at_position(pose, i, (each) => ({ ...each, ...change }));
/** What the left hand does. On its own it begins where it was: as the mirror of the right one, or beside it. */
export const with_left = (pose, left) => ({
  ...pose,
  left,
  positions: pose.positions.map(({ l, ...each }) =>
    left === "own"
      ? { ...each, l: l ?? { ...each.r, near: free_of_palm(each.r.near) } }
      : // a hand cannot lie in one that is not there
        left === "none" && each.r.near === "palm"
        ? { ...each, r: { ...each.r, near: "free" } }
        : each,
  ),
});
/** The movement it goes with, by name or null; one that has no hands of its own and no movement either has not been made. */
export const with_movement = (pose, movement) =>
  movement || pose?.positions.length
    ? { ...(pose ?? { ...BLANK_POSE, positions: [] }), movement }
    : null;
export const with_turned = (pose, turned) => ({ ...pose, turned });
/** One more position after this one, the same, a moment later; what comes after it is as much later. */
export function add_sign_position(pose, i, step = 0.35) {
  const { positions } = pose;
  return {
    ...pose,
    positions: [
      ...positions.slice(0, i + 1),
      { ...positions[i], at: positions[i].at + step, stop: true },
      ...positions
        .slice(i + 1)
        .map((each) => ({ ...each, at: each.at + step })),
    ],
  };
}
export const remove_sign_position = (pose, i) => {
  const left = pose.positions.filter((_, k) => k !== i),
    from = left[0].at;
  return {
    ...pose,
    positions: left.map((each) => ({ ...each, at: each.at - from })),
  };
};
export function with_sign_step(pose, i, seconds) {
  const by = pose.positions[i - 1].at + seconds - pose.positions[i].at;
  return {
    ...pose,
    positions: pose.positions.map((each, k) =>
      k < i ? each : { ...each, at: each.at + by },
    ),
  };
}
/** Where a hand goes that is pulled by so many metres, [x, y, z] of the character. */
export function pulled(body, side, arm, by) {
  const size = centimetre_of(body, side);
  return from_character(side, by).map((x, k) =>
    min(SIGN_ARM[k][1], max(SIGN_ARM[k][0], arm[k] + x / size)),
  );
}
