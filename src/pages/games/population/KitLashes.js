/**
 * Eyelashes, hair by hair. The kit names the edge of each lid (`lash_lines`, body vertices
 * from the inner corner to the outer one); how many lashes stand there, how long, curled and
 * fine they are and how they fan out are genes (`lash.*`), so every docent has its own. They
 * have the colour of the hair. Each lash is rooted on the lid between its vertices, and turns
 * about the ball with it: closed lids carry their lashes down. Axes as in the kit.
 */
import { dense_change } from "./KitFile.js";
import { hsv } from "./KitGenes.js";
import { random_of } from "./KitHair.js";
import { half_of } from "./KitLids.js";
import { add, cross, dot, turned, unit } from "./KitMath.js";

const SEGS = 4,
  SIDES = 3, // a lash has body: it is seen from every side
  PER = SEGS * SIDES + 1;
const { cos, sin, min, max, hypot, acos } = Math;

/** A smooth place on a line of vertices, as four of them with their shares. */
export function place_on(count, at) {
  const x = min(count - 1.0001, max(0, at * (count - 1))),
    i = Math.floor(x),
    t = x - i;
  const pick = (k) => min(count - 1, max(0, k));
  return [
    [pick(i - 1), 0.5 * (-t + 2 * t * t - t ** 3)],
    [i, 0.5 * (2 - 5 * t * t + 3 * t ** 3)],
    [pick(i + 1), 0.5 * (t + 4 * t * t - 3 * t ** 3)],
    [pick(i + 2), 0.5 * (-t * t + t ** 3)],
  ];
}

/** Even steps along a line of vertices, however close together these stand: 0..1 → 0..1. */
function evenly(line, list) {
  const at = line.map((v) => [0, 1, 2].map((c) => list[v * 3 + c])),
    far = [0];
  for (let i = 1; i < at.length; i++)
    far.push(far[i - 1] + hypot(...add(at[i], at[i - 1], -1)));
  return (s) => {
    const goal = min(1, max(0, s)) * far.at(-1);
    let i = 1;
    while (i < far.length - 1 && far[i] < goal) i++;
    return (
      (i - 1 + (goal - far[i - 1]) / (far[i] - far[i - 1] || 1)) /
      (line.length - 1)
    );
  };
}

/** Every lash of one individual: its root, its places along the way, its width. */
export function grow_lashes(kit, genome, shape, id) {
  const lines = kit.lash_lines;
  if (!lines || genome["lash.count"] === undefined) return null;
  const { body } = shape.parts,
    random = random_of(`${id} lashes`),
    size = genome[kit.height.gene] / 1.3,
    lashes = [];
  for (const [name, line] of Object.entries(lines)) {
    const [lid, side] = name.split("_"),
      upper = lid === "upper",
      out = side === "l" ? 1 : -1,
      joint = kit.joint[`eye_${side}`] * 3,
      eye = Array.from(shape.joints.subarray(joint, joint + 3));
    const count = Math.round(genome["lash.count"] * (upper ? 1 : 0.6)),
      long = genome["lash.length"] * size * (upper ? 1 : genome["lash.lower"]),
      thick = (genome["lash.thick"] / 1000) * size * (upper ? 1 : 0.8),
      curl = genome["lash.curl"],
      flare = genome["lash.flare"];
    // none in the inner corner, where the tears are; the outer one is where the lids meet,
    // and there they end
    const [from, to] = upper ? [0.1, 0.98] : [0.16, 0.95],
      even = evenly(line, body);
    // neighbours lean together a little, a few at a time
    let left = 0,
      lean = 0;
    for (let i = 0; i < count; i++) {
      const s = (i + 0.5 + random.normal(0, 0.3)) / count,
        along = min(1, max(0, s)),
        shares = place_on(line.length, even(from + (to - from) * along));
      const on = (list) =>
        shares.reduce(
          (sum, [k, w]) =>
            add(
              sum,
              [0, 1, 2].map((c) => list[line[k] * 3 + c]),
              w,
            ),
          [0, 0, 0],
        );
      const ahead = place_on(
        line.length,
        even(from + (to - from) * along) + 0.02,
      );
      let root = on(body);
      const tangent = unit(
        add(
          ahead.reduce(
            (sum, [k, w]) =>
              add(
                sum,
                [0, 1, 2].map((c) => body[line[k] * 3 + c]),
                w,
              ),
            [0, 0, 0],
          ),
          root,
          -1,
        ),
      );
      // two or three uneven rows
      const away = unit(add(root, eye, -1)),
        across = unit(cross(tangent, away));
      root = add(root, across, random.normal(0, 0.00035) * size);
      root = add(root, away, -0.0004 * size); // planted, not laid on
      if (left-- <= 0) {
        left = 2 + Math.floor(random.next() * 4);
        lean = random.normal(0, 0.12);
      }
      const fan = (along - 0.42) * (0.75 + 0.7 * flare) * (upper ? 1 : 0.8);
      let way = unit([
        away[0] * 0.8 + out * (fan + lean + random.normal(0, 0.07)),
        away[1] - 0.45,
        away[2] * 0.5 + (upper ? -0.02 : -0.42) + random.normal(0, 0.07),
      ]);
      const axis = unit(cross(way, [0, 0, upper ? 1 : -1])),
        bend =
          (upper ? 0.35 + 1.15 * curl : 0.15 + 0.5 * curl) *
          random.uniform(0.8, 1.2);
      // longest past the middle; flare draws the outer ones out; some have just grown again
      const young = random.next() < 0.12 ? random.uniform(0.45, 0.7) : 1,
        full =
          (0.58 + 0.42 * sin(Math.PI * min(1, along / 1.3 + 0.08))) *
          (1 + 0.4 * flare * along * along) *
          (along > 0.85 ? 1 - 2.6 * (along - 0.85) : 1);
      const length = long * full * young * random.uniform(0.82, 1.1),
        points = [root];
      for (let j = 0; j < SEGS; j++) {
        points.push(add(points[j], way, length / SEGS));
        way = turned(way, axis, bend / SEGS);
      }
      lashes.push({
        name,
        eye,
        line,
        shares,
        away,
        points,
        width: thick * (0.75 + 0.25 * young) * random.uniform(0.85, 1.15),
        tone: random.uniform(0.75, 1.1),
      });
    }
  }
  return lashes;
}

/** How a lid's movement `root` carries a lash about the ball: a turn, [axis, angle]. */
function carried(root, eye, change) {
  const a = unit(add(root, eye, -1)),
    b = unit(add(add(root, change), eye, -1)),
    axis = cross(a, b),
    l = hypot(...axis);
  return l < 1e-6 ? null : [axis.map((x) => x / l), acos(min(1, dot(a, b)))];
}

/**
 * The lashes as lists for a mesh: position, normal, color, uv, joints, weights, index, and
 * `moves`: per face shape that reaches a lid, the change of every vertex.
 */
export function lash_surface(kit, genome, shape, id, faces) {
  const lashes = grow_lashes(kit, genome, shape, id);
  if (!lashes?.length) return null;
  const n = lashes.length * PER,
    part = kit.parts.body,
    out = {
      count: n,
      position: new Float32Array(n * 3),
      normal: new Float32Array(n * 3),
      color: new Float32Array(n * 3),
      uv: new Float32Array(n * 2),
      joints: new Uint8Array(n * 4),
      weights: new Uint8Array(n * 4),
      index: [],
      pieces: lashes.length,
      moves: {},
    };
  const hair = hsv(genome["hair.h"], genome["hair.s"], genome["hair.v"]);
  lashes.forEach((lash, i) => {
    const { points, away, width, tone, line, shares } = lash,
      first = i * PER,
      skin = line[shares.reduce((a, b) => (b[1] > a[1] ? b : a))[0]];
    const put = (at, p, normal, along) => {
      out.position.set(p, at * 3);
      out.normal.set(normal, at * 3);
      out.color.set(
        hair.map((x) => min(1, x * tone * (0.8 + 0.3 * along))),
        at * 3,
      );
      out.joints.set(part.joints.subarray(skin * 4, skin * 4 + 4), at * 4);
      out.weights.set(part.weights.subarray(skin * 4, skin * 4 + 4), at * 4);
    };
    for (let j = 0; j < SEGS; j++) {
      const way = unit(add(points[j + 1], points[j], -1)),
        side = unit(cross(way, away)),
        up = cross(side, way),
        r = 0.5 * width * (1 - (j / SEGS) ** 1.6);
      for (let k = 0; k < SIDES; k++) {
        const angle = (k * 2 * Math.PI) / SIDES,
          round = add(
            side.map((x) => x * cos(angle)),
            up,
            sin(angle),
          );
        // lit much like the lid it grows from
        put(
          first + j * SIDES + k,
          add(points[j], round, r),
          unit(add(away, round, 0.5)),
          j / SEGS,
        );
        const a = first + j * SIDES + k,
          b = first + j * SIDES + ((k + 1) % SIDES);
        if (j < SEGS - 1)
          out.index.push(a, b, b + SIDES, a, b + SIDES, a + SIDES);
        else out.index.push(a, b, first + PER - 1);
      }
    }
    put(first + PER - 1, points[SEGS], away, 1);
  });
  if (!faces) return out;
  for (const [name, change] of Object.entries(part.morphs)) {
    if (faces !== true && !faces.includes(name)) continue;
    const lift = shape.moves?.[name],
      half = shape.moves?.[half_of(name)],
      dense = lift ?? dense_change(change, part.count),
      by = (v) => (lift ? 1 : shape.gain[v] * shape.scale);
    let list = null,
      bow = null;
    lashes.forEach(({ line, shares, points, eye }, i) => {
      const at_root = (moves) =>
          [0, 1, 2].map((c) =>
            shares.reduce(
              (sum, [k, w]) => sum + moves[line[k] * 3 + c] * by(line[k]) * w,
              0,
            ),
          ),
        move = at_root(dense);
      if (hypot(...move) < 2e-5) return;
      list ??= new Float32Array(n * 3);
      const turn = carried(points[0], eye, move),
        bend = half && at_root(half);
      for (let v = i * PER; v < (i + 1) * PER; v++) {
        const from = add(
            Array.from(out.position.subarray(v * 3, v * 3 + 3)),
            points[0],
            -1,
          ),
          to = turn ? turned(from, ...turn) : from;
        for (let c = 0; c < 3; c++) list[v * 3 + c] = move[c] + to[c] - from[c];
        if (!half) continue;
        // half way: turned half as far, less the straight way there
        bow ??= new Float32Array(n * 3);
        const there = turn ? turned(from, turn[0], turn[1] / 2) : from;
        for (let c = 0; c < 3; c++)
          bow[v * 3 + c] = bend[c] + there[c] - (from[c] + to[c]) / 2;
      }
    });
    if (list) out.moves[name] = list;
    if (bow) out.moves[half_of(name)] = bow;
  }
  return out;
}
