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
const CORNER = 0.85; // how far a corner goes down to the lower lid beside it
const OVER = 0.018; // the shut upper lid covers the edge of the lower one so far, in radii
const FRONT = 1.085; // and lies in front: distances from the middle, in radii
const BEHIND = 1.05;
const MEET = [0.1, 1]; // the skin beside the edges goes with them, along the skin in radii
const BROUGHT = [0.03, 0.2]; // skin that a blink moves so far, in radii, comes out of the crease
const CLEAR = [35, -48]; // where clear skin is looked up: outward and up, in degrees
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

/** The cubic that lies closest to points [x, y, weight]; steps at single points even out. */
export function even_line(points) {
  const rows = Array.from({ length: 4 }, () => new Array(5).fill(0));
  for (const [x, y, weight] of points)
    for (let a = 0; a < 4; a++) {
      for (let b = 0; b < 4; b++) rows[a][b] += weight * x ** (a + b);
      rows[a][4] += weight * x ** a * y;
    }
  for (let a = 0; a < 4; a++) {
    const best = rows
      .slice(a)
      .reduce(
        (m, row, i) => (Math.abs(row[a]) > Math.abs(rows[m][a]) ? a + i : m),
        a,
      );
    [rows[a], rows[best]] = [rows[best], rows[a]];
    for (let b = 0; b < 4; b++) {
      if (b === a) continue;
      const by = rows[b][a] / rows[a][a];
      for (let c = a; c < 5; c++) rows[b][c] -= by * rows[a][c];
    }
  }
  const f = rows.map((row, a) => row[4] / row[a]);
  return (x) => f[0] + x * (f[1] + x * (f[2] + x * f[3]));
}

/**
 * Shuts the lids on one even arc: that of the lower lid, from corner to corner. The model's
 * upper lid hangs over it in places and falls short of it in others, and drags the outer
 * corner far down. Changes `skin`; `open` is the same skin with the eye open.
 */
function met(lines, side, skin, open, { centre, radius }, far, size) {
  const out = Math.sign(centre[0]),
    // to the ear, up, distance in radii; the first two on a ball of radius 1
    of = (list, i) => {
      const v = centre.map((c, k) => list[i * 3 + k] - c),
        r = hypot(...v) || 1e-9;
      return [(v[0] * out) / r, v[2] / r, r / radius, v[1]];
    };
  const upper = lines[`upper_${side}`],
    lower = lines[`lower_${side}`],
    corner = lower.at(-1),
    ends = [lower[0], corner],
    low = lower.map((i) => of(skin, i)),
    last = low.at(-1);
  // the corners give way a little, and stay above the arc
  for (const [at, beside] of [
    [0, 1],
    [low.length - 1, low.length - 2],
  ])
    low[at][1] =
      of(open, lower[at])[1] * (1 - CORNER) + low[beside][1] * CORNER;
  const arc = even_line(
      low.map(([x, up], k) => [x, up, k === 0 || k === low.length - 1 ? 4 : 1]),
    ),
    [from, to] = [low[0][0], last[0]];
  const changes = [];
  for (const [line, over] of [
    [upper, OVER],
    [lower, 0],
  ])
    for (const i of line) {
      if (line === lower && ends.includes(i)) continue;
      const [x, up, r] = of(skin, i),
        t = Math.min(1, max(0, (x - from) / (to - from))),
        inside = smooth(0, 0.12, t) * (1 - smooth(0.88, 1, t));
      changes.push({
        at: Array.from(open.subarray(i * 3, i * 3 + 3)),
        up: arc(Math.min(to, max(from, x))) - over * inside - up,
        // the upper lid lies on the lower one, not in it
        r: over ? max(0, FRONT - r) * inside : Math.min(0, BEHIND - r) * inside,
      });
    }
  for (let i = 0; i < far.length; i++) {
    if (open[i * 3] * out <= 0 || far[i] >= size * MEET[1]) continue;
    const [x, up, r, ahead] = of(skin, i);
    if (ahead >= 0) continue;
    let sum = 0,
      by = 0,
      back = 0;
    for (const { at, up: u, r: deep } of changes) {
      const d = hypot(...at.map((c, k) => open[i * 3 + k] - c)) / size,
        weight = 1 / (d * d + 1e-5) ** 1.5;
      sum += weight;
      by += weight * u;
      back += weight * deep;
    }
    const much = 1 - smooth(...MEET, far[i] / size),
      high = up + (by / sum) * much,
      dist = (r + (back / sum) * (1 - smooth(0, 0.25, far[i] / size))) * radius,
      front = Math.sqrt(max(1e-4, 1 - x * x - high * high));
    skin.set(
      [
        centre[0] + x * out * dist,
        centre[1] - front * dist,
        centre[2] + high * dist,
      ],
      i * 3,
    );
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
      if (blink) {
        evened(part, goal, ball, loose);
        met(kit.lash_lines, side, goal, body, ball, far, size);
      }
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
  // what a shut lid brings out, with a soft rim; and the clear skin nearest to it, one place for
  // each eye: on the cheek below, off the lid
  const skin = { by: new Float32Array(n), side: new Uint8Array(n) },
    clear = Object.entries(SIDES).map(([side, name], eye) => {
      const ball = balls[side],
        move = moves[`eyeBlink${name}`],
        corner = kit.lash_lines[`upper_${side}`].at(-1) * 3;
      let best = [Infinity, 0];
      for (let i = 0; i < n; i++) {
        const k = i * 3;
        if (body[k] * ball.centre[0] <= 0) continue;
        skin.side[i] = eye;
        const [out, up, r] = seen(body.subarray(k, k + 3), ball),
          near = far[i] / size;
        if (r < 0.98 || r > 2) continue;
        const off = hypot(out - CLEAR[0], up - CLEAR[1]);
        if (near > 1 && off < best[0]) best = [off, i];
        const moved = move ? hypot(...move.subarray(k, k + 3)) / size : 0;
        // the outer corner is a dark fold too, though it hardly moves
        const beside =
          hypot(...[0, 1, 2].map((c) => body[k + c] - body[corner + c])) / size;
        skin.by[i] = max(
          smooth(...BROUGHT, moved) * (1 - smooth(1, REACH[1], near)),
          1 - smooth(0.45, 0.85, beside),
        );
      }
      return best[1];
    });
  for (let pass = 0; pass < 3; pass++) {
    const was = skin.by.slice();
    was.forEach((x, i) => {
      if (far[i] / size > REACH[1] || far[i] === 0) return;
      let sum = x;
      for (const k of around[i]) sum += was[k];
      skin.by[i] = sum / (around[i].size + 1);
    });
  }
  return {
    moves,
    normal,
    skin,
    clear,
    places: { at, near: close, fold, lift },
  };
}
