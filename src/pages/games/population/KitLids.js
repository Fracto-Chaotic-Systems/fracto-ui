/**
 * Eyelids. The model's lids stand off the ball, swing outward as they close, and in old age
 * hang in lumps. Here they lie on the ball, open, half shut or shut: a lid keeps where it is
 * seen from the middle of the eye, but not its distance from it. A straight way from open to
 * shut would cut through the ball, so a second shape bows it outward (`half_of`). The skin is
 * lit as it lies when shut, not as when open. Axes as in the kit, the line of sight is -y.
 */
import { from_lids } from "./KitBrows.js";
import { dense_change } from "./KitFile.js";
import { normals_of } from "./KitGenes.js";
import { smooth } from "./KitMath.js";

const { hypot, atan2, asin, exp, max, PI } = Math;
const DEGREE = PI / 180;
const THICK = 0.1; // how far a lid's outside stands off the ball, of the ball's radius
const OPEN = [0.3, 0.95]; // along the skin from the lid's edge: on the ball, on its own again
const REACH = [1.2, 1.7]; // as far as a shut lid may come from
const EVEN = 8; // passes
const ON_BALL = 0.85;
const MOVES = [0.02, 0.14]; // skin that hardly moves with a blink is not lid
const SIDES = { l: "Left", r: "Right" };
const HALF = ":half";

/** The shape that bows `name` outward on its way, and how much of it goes with `by` of that. */
export const half_of = (name) => name + HALF;
export const is_half = (name) => name.endsWith(HALF);
export const whole_of = (name) => name.replace(HALF, "");
export const half_way = (by) => 4 * by * (1 - by);

/** Middle and radius of each eyeball: { l: { centre, radius }, r: ... }. */
export function balls_of(kit, eyes, joints) {
  const out = {};
  for (const side of ["l", "r"]) {
    const joint = kit.joint[`eye_${side}`];
    if (joint === undefined) return null;
    const centre = Array.from(joints.subarray(joint * 3, joint * 3 + 3)),
      far = [];
    for (let i = 0; i < eyes.length; i += 3) {
      const v = centre.map((c, k) => eyes[i + k] - c),
        r = hypot(...v);
      // the white in front, beside the iris
      if (eyes[i] * centre[0] > 0 && -v[1] / r > 0.5 && -v[1] / r < 0.8)
        far.push(r);
    }
    far.sort((a, b) => a - b);
    out[side] = { centre, radius: far[far.length >> 1] };
  }
  return out;
}

/** A distance from the middle, in radii, as a lid's skin has it: just off the ball. */
export const hugged = (r, much) =>
  r <= 1 ? r : r + (1 + THICK * (1 - exp((1 - r) / THICK)) - r) * much;

/** Seen from the middle of the eye: outward (to the ear), up, distance in radii. */
function seen(p, { centre, radius }) {
  const x = (p[0] - centre[0]) * Math.sign(centre[0]),
    y = p[1] - centre[1],
    z = p[2] - centre[2],
    r = hypot(x, y, z) || 1e-9;
  return [asin(x / r) / DEGREE, atan2(z, -y) / DEGREE, r / radius];
}

function pulled(p, { centre, radius }, much) {
  const v = centre.map((c, k) => p[k] - c),
    r = hypot(...v) || 1e-9,
    by = (hugged(r / radius, much) * radius) / r;
  return centre.map((c, k) => c + v[k] * by);
}

/** How much of the ball's form a shut lid has, by where its skin is then. */
const shut_form = ([out, up]) =>
  smooth(-54, -28, out) *
  (1 - smooth(56, 80, out)) *
  smooth(-66, -44, up) *
  (1 - smooth(12, 42, up));

/** The same for an open lid: `near`, along the skin from its edge, in radii. */
const open_form = (near, [out, up]) =>
  (1 - smooth(OPEN[0], OPEN[1], near)) *
  smooth(-56, -38, out) *
  (1 - smooth(18, 44, up));

const beside = new WeakMap();
/** The neighbours of every skin vertex. */
export function neighbours({ index, source, count }) {
  if (!beside.has(source)) {
    const out = Array.from({ length: count }, () => new Set());
    for (let i = 0; i < index.length; i += 3) {
      const t = [0, 1, 2].map((k) => source[index[i + k]]);
      for (const a of t) for (const b of t) if (a !== b) out[a].add(b);
    }
    beside.set(source, out);
  }
  return beside.get(source);
}

/** Evens out how far the skin round a shut lid is from the ball: no dents, no ridges. */
function evened(part, skin, { centre, radius }, much) {
  const near = neighbours(part),
    mine = [...much.keys()],
    of = (i) => hypot(...centre.map((c, k) => skin[i * 3 + k] - c)) / radius;
  const r = new Map();
  const at = (i) => {
    if (!r.has(i)) r.set(i, of(i));
    return r.get(i);
  };
  const first = new Map(mine.map((i) => [i, at(i)]));
  for (let pass = 0; pass < EVEN; pass++) {
    const next = mine.map((i) => {
      const now = at(i);
      if (now < 1.02) return now; // the lid's inside
      let sum = now,
        count = 1;
      for (const k of near[i])
        if (at(k) >= 1.02) {
          sum += at(k);
          count++;
        }
      return now + (sum / count - now) * much.get(i);
    });
    mine.forEach((i, k) => r.set(i, next[k]));
  }
  for (const i of mine)
    for (let c = 0; c < 3; c++) {
      const k = i * 3 + c;
      skin[k] = centre[c] + ((skin[k] - centre[c]) * at(i)) / first.get(i);
    }
}

/**
 * Lays the open lids on the balls: changes `body` in place. Returns what `lid_shapes` needs,
 * or null if the kit does not name its lids.
 */
export function round_lids(kit, body, eyes, joints) {
  const lines = kit.lash_lines,
    balls = lines && balls_of(kit, eyes, joints);
  if (!balls) return null;
  const before = body.slice(),
    size = balls.l.radius,
    far = from_lids(
      body,
      kit.parts.body,
      Object.values(lines).flat(),
      size * REACH[1],
    );
  const much = new Float32Array(far.length),
    loose = { l: new Map(), r: new Map() };
  far.forEach((d, i) => {
    if (d > size * OPEN[1]) return;
    const p = before.subarray(i * 3, i * 3 + 3),
      ball = p[0] > 0 ? balls.l : balls.r;
    much[i] = open_form(d / size, seen(p, ball));
    body.set(pulled(p, ball, much[i]), i * 3);
    // softly into the skin beside it
    const near = d / size,
      soft =
        smooth(0.05, 0.3, near) *
        (1 - smooth(0.6, OPEN[1], near)) *
        (1 - ON_BALL * much[i]);
    if (soft > 0) loose[p[0] > 0 ? "l" : "r"].set(i, soft);
  });
  for (const side of ["l", "r"])
    evened(kit.parts.body, body, balls[side], loose[side]);
  return { before, far, size, much };
}

/**
 * The movements of the lids, in place of the model's: { shape name: change of every skin
 * vertex }, with a half-way shape for each blink; `normal`: how the light on the skin changes
 * from open to shut; `places`: where on the unfolded skin each vertex is, for the wrinkles.
 */
export function lid_shapes(kit, shape, open_normal, brow = 0) {
  const { before, far, much: open } = shape.lids,
    { body } = shape.parts,
    part = kit.parts.body,
    n = part.count,
    size = shape.lids.size,
    balls = balls_of(kit, shape.parts.eyes, shape.joints);
  // a lid slides out from under the brow; the skin that carries the brow stays
  const brows = kit.brow_lines && Object.values(kit.brow_lines).flat(),
    under = brows && from_lids(body, part, brows, brow / 2 + 0.4 * size);
  const free = (i) =>
    under
      ? max(
          smooth(brow / 2, brow / 2 + 0.35 * size, under[i]),
          1 - smooth(0.05, 0.22, far[i] / size),
        )
      : 1;
  const moves = {},
    shut = body.slice(),
    at = new Float32Array(n * 2),
    close = new Float32Array(n).fill(9),
    fold = new Float32Array(n),
    lift = new Float32Array(n);
  for (const [side, name] of Object.entries(SIDES))
    for (const kind of [
      "eyeBlink",
      "eyeSquint",
      "eyeWide",
      "eyeLookDown",
      "eyeLookUp",
    ]) {
      const morph = part.morphs[kind + name];
      if (!morph) continue;
      const change = dense_change(morph, n),
        ball = balls[side],
        blink = kind === "eyeBlink",
        move = new Float32Array(n * 3),
        half = blink ? new Float32Array(n * 3) : null;
      const goal = blink ? shut : body.slice(),
        loose = new Map();
      for (let i = 0; i < n; i++) {
        const k = i * 3,
          by = shape.gain[i] * shape.scale * (blink ? free(i) : 1),
          near = far[i] / size;
        if (body[k] * ball.centre[0] <= 0 || near >= REACH[1]) {
          for (let c = 0; c < 3; c++) move[k + c] = change[k + c] * by;
          continue;
        }
        const to = [0, 1, 2].map((c) => before[k + c] + change[k + c] * by),
          moved = (hypot(...change.subarray(k, k + 3)) * by) / size;
        const much = blink
          ? shut_form(seen(to, ball)) *
            (1 - smooth(...REACH, near)) *
            smooth(...MOVES, moved)
          : 0;
        // never less than the open lid had, or the skin beside it would jump
        goal.set(pulled(to, ball, max(much, open[i])), k);
        if (blink && near > 0.05)
          loose.set(
            i,
            smooth(0.05, 0.3, near) *
              (1 - smooth(...REACH, near)) *
              smooth(0, MOVES[1], moved) *
              (1 - ON_BALL * much), // the lid itself has its form already
          );
      }
      if (blink) evened(part, goal, ball, loose);
      for (let i = 0; i < n; i++) {
        const k = i * 3;
        if (body[k] * ball.centre[0] <= 0 || far[i] / size >= REACH[1])
          continue;
        const to = Array.from(goal.subarray(k, k + 3));
        for (let c = 0; c < 3; c++) move[k + c] = to[c] - body[k + c];
        if (!blink) continue;
        const v = ball.centre.map((x, c) => body[k + c] - x);
        at[i * 2] = atan2(v[0] * Math.sign(ball.centre[0]), -v[1]);
        at[i * 2 + 1] = asin(v[2] / (hypot(...v) || 1e-9));
        // how much a metre up is, seen from the middle of the eye
        lift[i] = 1 / max(hypot(v[0], v[1]), 1e-3);
        close[i] = far[i] / size;
        fold[i] = seen(to, ball)[1] * DEGREE;
        if (hypot(...move.subarray(k, k + 3)) < 1e-4) continue;
        // half way it is as far from the middle as at both ends
        const a = Array.from(body.subarray(k, k + 3)),
          mid = a.map((x, c) => (x + to[c]) / 2),
          r = (p) => hypot(...p.map((x, c) => x - ball.centre[c])),
          grow = (r(a) + r(to)) / 2 / (r(mid) || 1e-9) - 1;
        for (let c = 0; c < 3; c++)
          half[k + c] = (mid[c] - ball.centre[c]) * grow;
      }
      moves[kind + name] = move;
      if (half) moves[half_of(kind + name)] = half;
    }
  // along the skin the mesh goes in steps; folds do not
  const around = neighbours(part);
  for (let pass = 0; pass < 12; pass++) {
    const was = close.slice(),
      up = fold.slice();
    was.forEach((d, i) => {
      if (d === 0 || d > 8) return;
      let sum = d,
        turn = up[i],
        count = 1;
      for (const k of around[i])
        if (was[k] <= 8 && Math.abs(up[k] - up[i]) < 0.7) {
          sum += was[k];
          turn += up[k];
          count++;
        }
      close[i] = sum / count;
      if (pass < 4) fold[i] = turn / count;
    });
  }
  // from the outer corner, where the lids meet
  for (const [side, sign] of [
    ["l", 1],
    ["r", -1],
  ]) {
    const corner = kit.lash_lines[`upper_${side}`].at(-1),
      from = [at[corner * 2], at[corner * 2 + 1]];
    for (let i = 0; i < n; i++)
      if (body[i * 3] * sign > 0) {
        at[i * 2] -= from[0];
        at[i * 2 + 1] -= from[1];
      }
  }
  const normal = normals_of(shut, part.index, part.source);
  for (let k = 0; k < n * 3; k++) normal[k] -= open_normal[k];
  return { moves, normal, places: { at, near: close, fold, lift } };
}
