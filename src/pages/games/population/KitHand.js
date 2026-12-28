/**
 * Shapes of the hand, worked out on each docent's own hand. A movement says what the fingers do ("folded until
 * they lie on the palm, side by side, the thumb beside the index finger"), and how far each joint has to turn for that
 * depends on how long and thick the fingers are and where the palm is. A shape (rule `hand` of KitMovement.js):
 *
 *   bend      by finger, or `all`: degrees by which knuckle, middle and end joint bend; "palm" for the middle one:
 *             until the finger touches the palm
 *   together  fingers that lie side by side, touching
 *   thumb     `points`: where its three parts point, along the hand, the way the palm faces, and away from the little
 *             finger; `beside`: it closes from there until it touches that finger
 *
 * All is measured in the axes of the hand (those three), in metres from the wrist, on the body at rest.
 */
import { cross, dot, smooth, unit } from "./KitMath.js";

export const FINGERS = ["index", "middle", "ring", "pinky"];
const DEGREE = Math.PI / 180,
  PRESS = 0.0006, // metres by which soft skin gives way
  SQUEEZE = 0.94, // of their width, fingers side by side
  MOST_LEAN = 20 * DEGREE,
  PALM_BEND = [50, 135], // degrees between which the palm is looked for
  THUMB_OPEN = 45; // degrees
const { sin, cos, min, max, hypot } = Math;

const along = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t);
const minus = (a, b) => a.map((x, k) => x - b[k]);
const apart = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Which points of the skin belong to a hand, and to which of its joints; once for a kit. */
function hand_points(kit) {
  if (kit.hand_points) return kit.hand_points;
  const { count, joints, weights } = kit.parts.body,
    names = kit.skeleton.map(({ name }) => name);
  const lists = { l: { palm: [], parts: {} }, r: { palm: [], parts: {} } };
  for (let v = 0; v < count; v++) {
    const own = [0, 1, 2, 3]
        .map((k) => [names[joints[v * 4 + k]], weights[v * 4 + k]])
        .filter(([, w]) => w > 0),
      total = own.reduce((sum, [, w]) => sum + w, 0),
      [name, most] = own.reduce((a, b) => (b[1] > a[1] ? b : a), ["", 0]),
      list = lists[name.at(-1)];
    if (!list || !total) continue;
    if (/^(index|middle|ring|pinky|thumb)_0/.test(name) && most > 0.6 * total)
      (list.parts[name.slice(0, -2)] ??= []).push(v);
    const thumb = own
        .filter(([n]) => /^thumb_01/.test(n))
        .reduce((sum, [, w]) => sum + w, 0),
      hand = own
        .filter(([n]) => /^hand_/.test(n))
        .reduce((sum, [, w]) => sum + w, 0);
    if (hand + thumb > 0.8 * total) list.palm.push([v, thumb / (hand + thumb)]);
  }
  return (kit.hand_points = lists);
}

/** Both hands of an individual at rest: joints, sizes and skin. `skin`: its own points. */
export function hands_of(kit, body, skin) {
  if (body.joint.middle_03_r === undefined) return null;
  const points = hand_points(kit),
    at = (v) => [skin[v * 3], skin[v * 3 + 1], skin[v * 3 + 2]];
  return Object.fromEntries(
    ["l", "r"].map((side) => {
      const head = (name) => body.head[body.joint[`${name}_${side}`]],
        from = head("hand"),
        long = unit(minus(head("middle_01"), from)),
        curl = minus(head("middle_03"), head("middle_01")),
        palm = unit(curl.map((x, k) => x - long[k] * dot(curl, long)));
      let away = cross(long, palm);
      if (dot(away, minus(head("thumb_02"), from)) < 0)
        away = away.map((x) => -x);
      const axes = [long, palm, away],
        into = (p) => axes.map((axis) => dot(axis, minus(p, from))),
        turned_in = (d) => axes.map((axis) => dot(axis, d));
      const fingers = Object.fromEntries(
        ["thumb", ...FINGERS].map((finger) => {
          const joints = [1, 2, 3].map(
              (n) => body.joint[`${finger}_0${n}_${side}`],
            ),
            places = joints.map((j) => into(body.head[j])),
            last = joints[2];
          places.push(
            places[2].map(
              (x, k) =>
                x + turned_in(turn(body.rest[last], body.tail[last]))[k],
            ),
          );
          const parts = joints.map((joint, i) =>
            measured(
              places[i],
              places[i + 1],
              (points[side].parts[`${finger}_0${i + 1}`] ?? []).map((v) =>
                into(at(v)),
              ),
            ),
          );
          return [finger, { joints, places, parts }];
        }),
      );
      return [
        side,
        {
          axes,
          fingers,
          palm: points[side].palm.map(([v, thumb]) => [into(at(v)), thumb]),
        },
      ];
    }),
  );
}

function turn([x, y, z, w], v) {
  const t = cross([x, y, z], v).map((a) => 2 * a),
    u = cross([x, y, z], t);
  return v.map((a, k) => a + w * t[k] + u[k]);
}

/** One part of a finger: which way it lies, how long, wide (to one side) and thick (toward its pad) it is. */
function measured(a, b, skin) {
  const way = unit(minus(b, a)),
    long = apart(a, b),
    side = unit([0, 0, 1].map((x, k) => x - way[k] * way[2])),
    wide = [],
    thick = [];
  let pad = cross(way, side);
  if (pad[1] < 0) pad = pad.map((x) => -x);
  for (const p of skin) {
    const from = minus(p, a),
      t = dot(from, way) / long;
    if (t < 0.2 || t > 0.85) continue;
    wide.push(Math.abs(dot(from, side)));
    thick.push(dot(from, pad));
  }
  const of = (list, share) =>
    list.sort((x, y) => x - y)[Math.floor(list.length * share)] ?? long * 0.25;
  // the widest points are at the joints, and give way
  return { way, side, long, wide: of(wide, 0.75), thick: of(thick, 0.92) };
}

/** A finger bent by so many degrees at each joint, its first part leaning to the side by `lean`. */
function bent({ places, parts }, bend, lean) {
  const out = [];
  let at = places[0],
    angle = 0;
  parts.forEach((part, i) => {
    angle += bend[i] * DEGREE;
    const flat = [cos(angle), sin(angle), 0],
      by = i ? 0 : lean,
      way = [flat[0] * cos(by), flat[1] * cos(by), sin(by)],
      side = [-flat[0] * sin(by), -flat[1] * sin(by), cos(by)],
      to = at.map((x, k) => x + way[k] * part.long);
    out.push({
      ...part,
      from: at,
      to,
      way,
      side,
      pad: [-sin(angle), cos(angle), 0],
    });
    at = to;
  });
  return out;
}

/**
 * How far the tip of a bent finger is from the palm; less than nothing: in it. Only the tip counts: the flesh
 * below the knuckles folds away.
 */
function above_palm(parts, palm) {
  let least = Infinity;
  for (const { from, way, side, pad, long, wide, thick } of parts.slice(2))
    for (const p of palm) {
      const v = minus(p, from),
        t = dot(v, way) / long,
        x = dot(v, side) / wide;
      if (t < 0.35 || t > 1.05 || Math.abs(x) > 0.9) continue;
      least = min(
        least,
        dot(v, pad) -
          thick * Math.sqrt(1 - x * x) * (1 - 0.35 * smooth(0.75, 1.05, t)),
      );
    }
  return least;
}

/** The first angle from `a` to `b` at which `gap(angle)` closes; `b`, if it does not. */
function closes(a, b, gap) {
  const steps = 24;
  let open = a;
  for (let i = 0; i <= steps; i++) {
    const angle = a + ((b - a) * i) / steps;
    if (gap(angle) > 0) {
      open = angle;
      continue;
    }
    let shut = angle;
    for (let k = 0; k < 8; k++) {
      const middle = (open + shut) / 2;
      if (gap(middle) > 0) open = middle;
      else shut = middle;
    }
    return open;
  }
  return b;
}

const between = (one, other) => {
  let least = Infinity;
  for (const a of one)
    for (const b of other)
      for (let i = 0; i <= 6; i++)
        for (let k = 0; k <= 6; k++)
          least = min(
            least,
            apart(along(a.from, a.to, i / 6), along(b.from, b.to, k / 6)) -
              (a.wide + b.wide) * SQUEEZE,
          );
  return least;
};

/** The parts of the thumb pointing where they should, all but the first turned away from the hand by `open` degrees. */
function thumb_at({ places, parts }, points, open) {
  let at = places[0],
    was = null;
  return parts.map((part, i) => {
    const [l, p, s] = unit(points[i]),
      by = i ? open * DEGREE : 0,
      way = [l * cos(by) - s * sin(by), p, s * cos(by) + l * sin(by)],
      to = at.map((x, k) => x + way[k] * part.long),
      change = was ? spin(was, part, way) : swing_of(part.way, way);
    was = change;
    const item = { ...part, from: at, to, way, change };
    at = to;
    return item;
  });
}
const swing_of = (a, b) => {
  const q = [...cross(a, b), 1 + dot(a, b)],
    l = hypot(...q);
  return q.map((x) => x / l);
};
const times = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
/** From where the part before it takes it, the shortest way. */
const spin = (above, part, way) =>
  times(swing_of(turn(above, part.way), way), above);

/** The turn that brings two directions, square to each other, onto two others. */
function onto(way, side, to_way, to_side) {
  const first = swing_of(way, to_way),
    now = turn(first, side),
    angle = Math.atan2(dot(cross(now, to_side), to_way), dot(now, to_side));
  return times(
    [...to_way.map((x) => x * sin(angle / 2)), cos(angle / 2)],
    first,
  );
}

/**
 * A hand in a shape: for each joint, its turn from rest in the body's axes, given the hand itself at rest; the
 * joints of a finger one after the other.
 */
export function shape_hand(hand, { bend, together = [], thumb }) {
  const { fingers, axes } = hand,
    out = [],
    done = {};
  // the ball of the thumb goes with its first part, and the fingers lie on it
  const base = thumb && thumb_at(fingers.thumb, thumb.points, 0)[0],
    root = fingers.thumb.places[0],
    palm = hand.palm
      .map(([p, share]) =>
        base && share
          ? along(
              p,
              turn(base.change, minus(p, root)).map((x, k) => x + root[k]),
              share,
            )
          : p,
      )
      .filter((p) => p[1] > 0.003);
  // side by side: each as far from the next as both are wide, all of them together where they lean least
  const row = together.map((name) => fingers[name]),
    wide = row.map(({ parts }) => (parts[1].wide + parts[2].wide) / 2),
    places = [0];
  for (let i = 1; i < row.length; i++)
    places.push(places[i - 1] - (wide[i - 1] + wide[i]) * SQUEEZE);
  const shift =
    row.reduce((sum, { places: [at] }, i) => sum + at[2] - places[i], 0) /
    (row.length || 1);
  for (const name of FINGERS) {
    const finger = fingers[name],
      angles = [...(bend[name] ?? bend.all)],
      i = together.indexOf(name),
      off = i < 0 ? 0 : places[i] + shift - finger.places[0][2],
      lean = Math.asin(
        max(-sin(MOST_LEAN), min(sin(MOST_LEAN), off / finger.parts[0].long)),
      );
    if (angles[1] === "palm")
      angles[1] = closes(
        ...PALM_BEND,
        (angle) =>
          above_palm(bent(finger, [angles[0], angle, angles[2]], lean), palm) +
          PRESS,
      );
    done[name] = bent(finger, angles, lean).map((part, k) => ({
      ...part,
      change: onto(
        finger.parts[k].way,
        finger.parts[k].side,
        part.way,
        part.side,
      ),
    }));
  }
  if (thumb) {
    const other = thumb.beside && done[thumb.beside],
      open = other
        ? closes(
            THUMB_OPEN,
            -THUMB_OPEN,
            (angle) =>
              between(
                thumb_at(fingers.thumb, thumb.points, angle).slice(1),
                other,
              ) + PRESS,
          )
        : 0;
    done.thumb = thumb_at(fingers.thumb, thumb.points, open);
  }
  // from the axes of the hand to those of the body; a mirrored hand turns the other way
  const mirrored = dot(cross(axes[0], axes[1]), axes[2]) < 0 ? -1 : 1;
  for (const [name, parts] of Object.entries(done))
    parts.forEach(({ change: [x, y, z, w] }, i) => {
      const q = [0, 1, 2].map(
        (k) => mirrored * (x * axes[0][k] + y * axes[1][k] + z * axes[2][k]),
      );
      out.push([fingers[name].joints[i], [...q, w], i]);
    });
  return { turns: out, parts: done };
}
