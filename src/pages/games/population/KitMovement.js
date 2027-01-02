/**
 * Movements belong to the species, not to an individual (fracto-movement/1): turns
 * of joints away from rest, values of face shapes and hair states, 30 times a second.
 * One file serves every docent; what depends on the individual is worked out here.
 */
import { stronger, wear } from "./KitExpressions.js";
import { gaze_at, look, look_at } from "./KitGaze.js";
import { shape_hand } from "./KitHand.js";

export const MOVEMENT_SCHEMA = "fracto-movement/1";
const ROOT = "Root"; // moves through the room, in metres, the same for everyone
const { min, max, hypot, sqrt } = Math;

const decode = (text, scale) => {
  const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0)),
    raw = new Int16Array(bytes.buffer);
  return Float32Array.from(raw, (x) => x * scale);
};

/** `expressions`: what the names of the faces it wears stand for (KitExpressions.js). */
export function open_movement(doc, expressions = null) {
  if (doc?.schema !== MOVEMENT_SCHEMA) throw new Error("movement_schema");
  const each = (object, change) =>
    Object.entries(object ?? {}).map(([name, value]) => [name, change(value)]);
  const places = each(doc.places, ({ data, scale }) => decode(data, scale)),
    root = places.find(([name]) => name === ROOT)?.[1];
  return {
    ...doc,
    turns: each(doc.turns, (text) => decode(text, 1 / 32767)),
    places,
    // such as the hop: it does not end where it began
    travels:
      !!root &&
      root.length > 3 &&
      hypot(...root.slice(-3)) > 0.05 &&
      hypot(...root.slice(0, 3)) < 0.05,
    values: wear(
      each(doc.values, (text) => decode(text, 1 / 10000)),
      each(doc.expressions, (text) => decode(text, 1 / 10000)),
      expressions,
    ),
    // of a layer: how far each joint is taken over, frame by frame
    ...(doc.over
      ? { much: new Map(each(doc.much, (text) => decode(text, 1 / 10000))) }
      : {}),
  };
}

export const multiply = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const inverse = (q) => [-q[0], -q[1], -q[2], q[3]];
export function rotate(q, v) {
  const [x, y, z, w] = q,
    tx = 2 * (y * v[2] - z * v[1]),
    ty = 2 * (z * v[0] - x * v[2]),
    tz = 2 * (x * v[1] - y * v[0]);
  return [
    v[0] + w * tx + y * tz - z * ty,
    v[1] + w * ty + z * tx - x * tz,
    v[2] + w * tz + x * ty - y * tx,
  ];
}
/** The smallest turn that brings direction a onto direction b. */
export function swing(a, b) {
  const la = hypot(...a),
    lb = hypot(...b),
    d = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb),
    c = [
      (a[1] * b[2] - a[2] * b[1]) / (la * lb),
      (a[2] * b[0] - a[0] * b[2]) / (la * lb),
      (a[0] * b[1] - a[1] * b[0]) / (la * lb),
    ],
    w = 1 + d;
  if (w < 1e-6) return [0, 0, 0, 1];
  const l = sqrt(c[0] ** 2 + c[1] ** 2 + c[2] ** 2 + w * w);
  return [c[0] / l, c[1] / l, c[2] / l, w / l];
}
const partly = (q, t) => {
  const s = q[3] < 0 ? -1 : 1,
    r = [q[0] * s * t, q[1] * s * t, q[2] * s * t, 1 - t + q[3] * s * t],
    l = hypot(...r);
  return r.map((x) => x / l);
};

/** Reads list (size numbers per frame, or one frame for all) at frame f. */
function read(list, size, f) {
  const last = list.length / size - 1,
    i = min(last, Math.floor(f)),
    j = min(last, i + 1),
    t = f - i;
  const out = new Array(size);
  let flip = 1;
  if (size === 4) {
    let d = 0;
    for (let k = 0; k < 4; k++) d += list[i * 4 + k] * list[j * 4 + k];
    if (d < 0) flip = -1;
  }
  for (let k = 0; k < size; k++)
    out[k] = list[i * size + k] * (1 - t) + flip * list[j * size + k] * t;
  if (size !== 4) return out;
  const l = hypot(...out);
  return out.map((x) => x / l);
}

const ease = (t) => {
  const x = min(1, max(0, t));
  return x * x * (3 - 2 * x);
};

const REST_SECONDS = 1.2; // before and after a movement that ends elsewhere
/** Seconds into a movement that is played over and over; one that ends elsewhere rests there. */
export function moment_of(movement, alive) {
  // the last frame of a cycle is its first again
  if (movement.cycle) return alive % ((movement.frames - 1) / movement.fps);
  const long = movement.frames / movement.fps;
  if (!movement.travels) return alive % long;
  const t = alive % (long + 1.5 * REST_SECONDS);
  return Math.max(0, t - REST_SECONDS / 2); // held at its first and last frames
}

/**
 * The moment of what lies under a layer: a movement goes on for itself, another layer keeps time
 * with it. `steady`: it stays at that frame, as a torch is held whatever else one does. `waits`: from the frame `at` that one is held for so many `frames`, so that a
 * raised hand stays up for as long as it is waved. `whole`: the moment of the uppermost layer.
 */
function beneath({ base, waits, fps }, seconds, alive, whole) {
  if (!base.base) return moment_of(base, alive);
  if (base.steady !== undefined) return base.steady / base.fps;
  if (base.fits) return fitted(base, whole);
  if (!waits) return seconds;
  const at = waits.at / fps,
    long = waits.frames / fps;
  return seconds < at ? seconds : max(at, seconds - long);
}

const seconds_of = ({ frames, fps }) => (frames - 1) / fps;
/** A posture lasts as long as all that is laid over it: between the frames of `fits` it is stretched. */
function fitted(posture, { seconds, long }) {
  const [a, b] = posture.fits.map((f) => f / posture.fps),
    rest = seconds_of(posture) - b, // the way back takes its own time
    c = max(a, long - rest);
  if (seconds <= a) return seconds;
  return seconds >= c
    ? b + seconds - c
    : a + ((b - a) * (seconds - a)) / (c - a);
}
const whole_of = (movement, seconds) => ({
  seconds,
  long: seconds_of(movement),
});

/** What a layer does to the pose of what it lies on. Changes the pose. */
function lay(body, layer, seconds, pose) {
  const f = max(0, min(layer.frames - 1, seconds * layer.fps)),
    { turns, places, values } = pose;
  for (const [name, list] of layer.turns) {
    const j = body.joint[name];
    if (j === undefined) continue;
    const own = read(list, 4, f);
    if (layer.adds?.includes(name)) {
      turns[j] = multiply(turns[j], own);
      continue;
    }
    const track = layer.much.get(name),
      by = track ? read(track, 1, f)[0] : 1,
      to = multiply(body.rest_turn[j], own);
    // the shortest way there from wherever it is
    turns[j] = multiply(turns[j], partly(multiply(inverse(turns[j]), to), by));
  }
  for (const [name, list] of layer.values)
    values[name] = stronger(values[name] ?? 0, read(list, 1, f)[0]);
  for (const rule of layer.rules ?? [])
    RULES[rule.rule]?.(body, turns, rule, f, layer, values, places, pose.holds);
  return pose;
}

/**
 * The pose of one individual at a moment of a movement:
 * local rotation per joint, local position per joint, named values, and what the hands hold.
 * `alive`: seconds that run on past its end, for what lies under a layer. A movement can be worked out instead of read (`made`): a sign.
 */
export function pose_at(
  body,
  movement,
  seconds,
  alive = seconds,
  whole = whole_of(movement, seconds),
) {
  if (movement.made) return movement.made.pose(body, seconds, alive);
  if (movement.base)
    return lay(
      body,
      movement,
      seconds,
      pose_at(
        body,
        movement.base,
        beneath(movement, seconds, alive, whole),
        alive,
        whole,
      ),
    );
  const f = max(0, min(movement.frames - 1, seconds * movement.fps));
  const turns = body.rest_turn.map((q) => q),
    places = body.rest_place.map((p) => p),
    values = {},
    holds = [];
  for (const [name, list] of movement.turns) {
    const j = body.joint[name];
    if (j !== undefined)
      turns[j] = multiply(body.rest_turn[j], read(list, 4, f));
  }
  for (const [name, list] of movement.places) {
    const j = body.joint[name];
    if (j === undefined) continue;
    const move = rotate(body.rest_turn[j], read(list, 3, f));
    places[j] = places[j].map(
      (x, k) => x + move[k] * (name === ROOT ? 1 : body.reach[j]),
    );
  }
  for (const [name, list] of movement.values)
    values[name] = read(list, 1, f)[0];
  // whatever they do, their eyes are on one thing, not each on its own way
  if (!movement.turns.some(([name]) => name === "eye_l"))
    look(body, turns, gaze_at(body, 0, 0));
  for (const rule of movement.rules ?? [])
    RULES[rule.rule]?.(body, turns, rule, f, movement, values, places, holds);
  return { turns, places, values, holds };
}

/** Only the values of a movement, at any moment of it. */
export function values_at(
  movement,
  seconds,
  alive = seconds,
  whole = whole_of(movement, seconds),
) {
  if (movement.made) return movement.made.values(seconds, alive);
  const f = max(0, min(movement.frames - 1, seconds * movement.fps)),
    under = movement.base
      ? values_at(
          movement.base,
          beneath(movement, seconds, alive, whole),
          alive,
          whole,
        )
      : {};
  for (const [name, list] of movement.values)
    under[name] = stronger(under[name] ?? 0, read(list, 1, f)[0]);
  return under;
}

/** Joint positions and turns in the character's space, for some joints. */
export function chain(body, turns, places, joint) {
  const up = body.parent[joint];
  if (up < 0) return { p: places[joint], q: turns[joint] };
  const a = chain(body, turns, places, up),
    move = rotate(a.q, places[joint]);
  return {
    p: a.p.map((x, k) => x + move[k]),
    q: multiply(a.q, turns[joint]),
  };
}

/** The soles of a body: under the heel, the ball and the toes, as their joints see them. */
function soles_of(body) {
  if (body.soles !== undefined) return body.soles;
  const from = (joint, [x, y]) =>
    rotate(
      inverse(body.rest[joint]),
      [x, y, 0].map((v, k) => v - body.head[joint][k]),
    );
  const soles = ["l", "r"].map((s) => {
    const [foot, ball, tip] = ["foot", "ball", "toe_middle_02"].map(
      (name) => body.joint[`${name}_${s}`],
    );
    if ([foot, ball, tip].includes(undefined)) return null;
    const a = body.head[foot],
      b = body.head[ball],
      c = body.head[tip],
      size = (a[1] - b[1]) / 0.127; // of the foot, to that of the kit's own body
    return {
      foot,
      ball,
      points: [from(foot, [a[0], a[1] + 0.038 * size]), from(foot, b)],
      toe: from(ball, [c[0], c[1] - 0.018 * size]),
    };
  });
  return (body.soles = soles.includes(null) ? null : soles);
}

/** How high the lowest point of a sole is. */
function height_of_sole(body, turns, places, { foot, ball, points, toe }) {
  const at = chain(body, turns, places, foot),
    front = chain(body, turns, places, ball);
  return min(
    ...points.map((point) => at.p[2] + rotate(at.q, point)[2]),
    front.p[2] + rotate(front.q, toe)[2],
  );
}

const FINGERS = ["thumb", "index", "middle", "ring", "pinky"];
/** What a species' shared movement must leave to the individual's own measures. */
const RULES = {
  /**
   * Both eyes on a point: `path`, for each frame how far to the docent's left and up it is, in
   * degrees, at `distance` metres; `near`, for each frame how much they look instead at
   * a point `before` metres in front of the tip of the nose.
   */
  eyes_on(body, turns, { path, distance, near, before }, f, movement, values) {
    const at = (list) => {
      if (!list) return 0;
      const i = min(list.length - 1, Math.floor(f)),
        next = list[min(list.length - 1, i + 1)];
      return Array.isArray(list[i])
        ? list[i].map((x, k) => x + (next[k] - x) * (f - i))
        : list[i] + (next - list[i]) * (f - i);
    };
    const [left, up] = path ? at(path) : [0, 0];
    look(
      body,
      turns,
      gaze_at(body, left, up, distance, at(near), before),
      values,
    );
  },
  /**
   * Head and eyes on a spot: `point`, in metres from where the movement begins, on the ground there;
   * `much`, for each frame how far they are on it; `bow`, by how many degrees the head is inclined at most.
   */
  look_at(body, turns, { point, much, bow }, f, movement, values, places) {
    const i = min(much.length - 1, Math.floor(f)),
      next = much[min(much.length - 1, i + 1)];
    look_at(
      body,
      { turns, places },
      point,
      much[i] + (next - much[i]) * (f - i),
      bow,
      values,
    );
  },
  /**
   * The lowest sole is as high above the floor as `high` says for each frame: the hips go
   * up or down for it. The same turns bring feet to other heights on longer or shorter legs.
   * `side`: of the leg that carries, if only that one counts.
   */
  soles_on_floor(body, turns, { high, side }, f, movement, values, places) {
    const pelvis = body.joint.pelvis,
      up = body.parent[pelvis],
      soles = soles_of(body);
    if (!soles) return;
    const i = min(high.length - 1, Math.floor(f)),
      wanted =
        high[i] + (high[min(high.length - 1, i + 1)] - high[i]) * (f - i);
    const low = min(
      ...soles
        .filter((_, k) => !side || "lr"[k] === side)
        .map((sole) => height_of_sole(body, turns, places, sole)),
    );
    const lift = wanted * body.reach[pelvis] - low,
      move = rotate(inverse(up < 0 ? [0, 0, 0, 1] : turns[up]), [0, 0, lift]);
    places[pelvis] = places[pelvis].map((x, k) => x + move[k]);
  },
  /**
   * The foot of a leg that does not carry comes down to the floor, or up to it: hip and knee bend for it, the foot
   * stays turned as it is. After `soles_on_floor`.
   */
  foot_on_floor(body, turns, { side }, f, movement, values, places) {
    const sole = soles_of(body)?.["lr".indexOf(side)];
    if (!sole) return;
    const [thigh, calf] = ["thigh", "calf"].map(
        (name) => body.joint[`${name}_${side}`],
      ),
      [hip, knee, ankle] = [thigh, calf, sole.foot].map((j) =>
        chain(body, turns, places, j),
      ),
      less = (a, b) => a.map((x, k) => x - b[k]),
      dot = (a, b) => a.reduce((sum, x, k) => sum + x * b[k], 0),
      to = [...ankle.p];
    to[2] -= height_of_sole(body, turns, places, sole);
    const upper = less(knee.p, hip.p),
      a = hypot(...upper),
      b = hypot(...less(ankle.p, knee.p)),
      way = less(to, hip.p),
      long = min(hypot(...way), 0.9995 * (a + b)),
      along = way.map((x) => x / hypot(...way)),
      out = upper.map((x, k) => x - along[k] * dot(upper, along)), // where the knee points
      far = hypot(...out) || 1,
      ahead = (a * a - b * b + long * long) / (2 * long),
      bent = sqrt(max(0, a * a - ahead * ahead)) / far,
      now = along.map((x, k) => x * ahead + out[k] * bent),
      q_thigh = multiply(swing(upper, now), hip.q),
      q_calf = multiply(
        swing(
          less(ankle.p, knee.p),
          along.map((x, k) => x * long - now[k]),
        ),
        knee.q,
      ),
      above = chain(body, turns, places, body.parent[thigh]).q;
    turns[thigh] = multiply(inverse(above), q_thigh);
    turns[calf] = multiply(inverse(q_thigh), q_calf);
    turns[sole.foot] = multiply(inverse(q_calf), ankle.q);
  },
  /**
   * The fingers of one hand take a shape: a name (`shapes` of the kit's hands, KitHandShape.js), or words
   * (KitHand.js), worked out once per individual; `much`, for each
   * frame how far, from wherever they are.
   */
  hand(body, turns, { side, shape, much }, f) {
    const hand = body.hands?.[side],
      i = min(much.length - 1, Math.floor(f)),
      by = much[i] + (much[min(much.length - 1, i + 1)] - much[i]) * (f - i);
    if (!hand || by <= 0) return;
    hand.fits ??= new Map();
    const key = JSON.stringify(shape);
    if (!hand.fits.has(key)) {
      hand.fits.set(
        key,
        own_turns(hand, shape).map(([j, own]) => {
          const rest = body.rest[j];
          return [
            j,
            multiply(
              body.rest_turn[j],
              multiply(inverse(rest), multiply(own, rest)),
            ),
          ];
        }),
      );
    }
    for (const [j, to] of hand.fits.get(key))
      turns[j] = multiply(
        turns[j],
        partly(multiply(inverse(turns[j]), to), by),
      );
  },
  /**
   * A thing in one hand (KitThings.js): `what`, a model of the asset library, and by which `handle` of the kit's hands
   * it is held; for each frame, how much of it is `there` and how much it `burns`, 0 to 1. The shape of the
   * hand is a rule of its own.
   */
  holds(
    body,
    turns,
    { what, side, handle, there, burns },
    f,
    movement,
    values,
    places,
    holds,
  ) {
    const at = (list) => {
      const i = min(list.length - 1, Math.floor(f));
      return list[i] + (list[min(list.length - 1, i + 1)] - list[i]) * (f - i);
    };
    holds.push({ what, side, handle, there: at(there), burns: at(burns) });
  },
  /** Hands carry on the line of the forearms. */
  hands_follow_arms(body, turns) {
    for (const s of "lr") {
      const hand = body.joint[`hand_${s}`],
        knuckle = body.joint[`middle_01_${s}`];
      const now = rotate(turns[hand], body.rest_place[knuckle]);
      turns[hand] = multiply(swing(now, body.rest_place[hand]), turns[hand]);
    }
  },
  /** Fingertips meet in the middle, thumb to thumb. Solved once per individual. */
  hands_meet(body, turns, rule, f, movement) {
    const [a, b, c, d] = rule.frames,
      by =
        f < b ? ease((f - a) / (b - a)) : f <= c ? 1 : ease((d - f) / (d - c));
    if (by <= 0) return;
    body.fits ??= new Map();
    let fit = body.fits.get(movement.name);
    if (!fit) {
      fit = [];
      body.fits.set(movement.name, fit); // set first: the solving below asks for this pose
      fit.push(...meet(body, movement, rule));
    }
    for (const [joint, q] of fit)
      turns[joint] = multiply(partly(q, by), turns[joint]);
  },
};

/** What each joint of a hand turns by itself: of a shape known to the kit by name, or worked out from words. */
function own_turns(hand, shape) {
  if (typeof shape === "string") return hand.known(shape) ?? [];
  let above;
  return shape_hand(hand, shape).turns.map(([j, change, n]) => {
    const own = n ? multiply(inverse(above), change) : change;
    above = change;
    return [j, own];
  });
}

function meet(body, movement, rule) {
  const plain = {
    ...movement,
    rules: movement.rules.filter((r) => r !== rule),
  };
  const { turns, places } = pose_at(
    body,
    plain,
    (rule.frames[1] + rule.frames[2]) / 2 / movement.fps,
  );
  const out = [],
    gap = rule.gap ?? 0.0014;
  const tip = (finger, s) => {
    const last = body.joint[`${finger}_03_${s}`],
      at = chain(body, turns, places, last),
      move = rotate(at.q, body.tail[last]);
    return at.p.map((x, k) => x + move[k]);
  };
  const add = (joint, q) => {
    turns[joint] = multiply(q, turns[joint]);
    out.push([joint, q]);
  };
  for (const s of "lr") {
    const x = s === "l" ? 1 : -1;
    // the forearm swings about the upright until the long fingers reach the middle
    const elbow = body.joint[`lowerarm_${s}`],
      up = rotate(
        inverse(chain(body, turns, places, body.parent[elbow]).q),
        [0, 0, 1],
      ),
      was = turns[elbow];
    const miss = (angle) => {
      const q = [
        ...up.map((c) => c * Math.sin(angle / 2)),
        Math.cos(angle / 2),
      ];
      turns[elbow] = multiply(q, was);
      // near enough for the long fingers, and for the little one to reach as well
      const root = chain(body, turns, places, body.joint[`pinky_01_${s}`]).p,
        end = tip("pinky", s),
        long = hypot(...end.map((c, k) => c - root[k]));
      const v = max(
        ((tip("middle", s)[0] + tip("ring", s)[0]) / 2) * x - gap,
        root[0] * x - gap - 0.985 * long,
      );
      turns[elbow] = was;
      return [v, q];
    };
    let a0 = 0,
      a1 = 0.05,
      m0 = miss(a0)[0],
      q = [0, 0, 0, 1];
    for (let i = 0; i < 12; i++) {
      const [m1, q1] = miss(a1);
      q = q1;
      if (Math.abs(m1) < 1e-5 || m1 === m0) break;
      const next = max(-0.9, min(0.9, a1 - (m1 * (a1 - a0)) / (m1 - m0)));
      a0 = a1;
      m0 = m1;
      a1 = next;
    }
    add(elbow, q);
    for (const finger of FINGERS) {
      const j = body.joint[`${finger}_01_${s}`],
        root = chain(body, turns, places, j).p,
        end = tip(finger, s),
        reach = end.map((c, k) => c - root[k]),
        across =
          gap * (finger === "thumb" ? 3 : finger === "index" ? 2 : 1) * x -
          root[0],
        long = hypot(...reach),
        flat = hypot(reach[1], reach[2]) || 1e-9,
        rest = sqrt(max(0, long ** 2 - across ** 2));
      const want = [across, (reach[1] / flat) * rest, (reach[2] / flat) * rest];
      const back = inverse(chain(body, turns, places, body.parent[j]).q);
      add(j, swing(rotate(back, reach), rotate(back, want)));
    }
  }
  return out;
}
