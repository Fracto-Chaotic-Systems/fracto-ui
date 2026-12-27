/**
 * The swatch: a ribbon of vibrant hair in the colour of a docent's torch, won by
 * serving a torch room (game/characters/docents/swatches.json, ADR-0029). It grows
 * from one thin row that begins at the hairline and runs back, is as long as the rest
 * of the hair, and flows with it: it lies on top, does what the hair does a moment
 * earlier, and now and then a wave runs along it. Only for a reason does it act alone:
 * point, wipe the brow, lie over an ear. It can also glow and sparkle.
 *
 * The values below are its vocabulary. The movements use them as a default; what is
 * said and felt in a conversation is to set them live, as it does the face
 * (`extra` in KitCharacter's `play` and `show`).
 *
 * Axes as in the kit: x the docent's left, -y front, z up, metres.
 */
import { HAIR_POINTS, smooth } from "./KitMath.js";

const SEGS = HAIR_POINTS - 1;
const AHEAD = 0.006; // metres
const OVER = 0.015; // the ribbon rides this high over the middle of a lock
const OUTMOST = 0.72; // of half the breadth of the hair
const EVERY = 11; // seconds from one wave of its own to the next
/** Guide curves side by side across the ribbon. */
export const RIBBON_ROWS = 9;
const { hypot, sin, cos, min, max, sqrt, PI } = Math;
const WAYS = {
  swatchAhead: [0, -1, 0],
  swatchBack: [0, 1, 0],
  swatchLeft: [1, 0, 0],
  swatchRight: [-1, 0, 0],
  swatchUp: [0, 0, 1],
  swatchDown: [0, 0, -1],
};
/** Every value of a movement that the swatch answers to, 0 to 1. */
export const SWATCH_VALUES = [
  ...Object.keys(WAYS),
  "swatchWipe",
  "swatchDrape",
  "swatchRipple",
  "swatchGlow",
  "swatchSparkle",
];

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const plus = (a, b, by = 1) => a.map((x, k) => x + b[k] * by);
const mix = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t);
const unit = (v) => {
  const l = hypot(...v) || 1e-9;
  return v.map((x) => x / l);
};
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** What is left of a when b is taken out of it. */
const beside = (a, b) => unit(plus(a, b, -dot(a, b)));

/**
 * Where the row stands: its middle, the skin's normal and its line, which runs front to back,
 * parallel to the middle line of the head wherever it stands (user, 2026-12-25). Its first
 * hair is the frontmost there is on that line, so it is always at the hairline, uncovered.
 * `place.turn` and `turn`: how far to the side, in degrees from the front (the docent's left
 * positive); behind the ears it is the lowest hair in that direction instead. `roots`: places
 * where hair grows, with the skin's normal there: { p, n }.
 */
export function swatch_row(place, turn, wide, centre, roots) {
  const to = place.turn + turn,
    seen = roots.map(({ p, n }) => {
      const d = unit(minus(p, centre)),
        angle = (Math.atan2(d[0], -d[1]) * 180) / PI - to;
      return {
        p,
        n,
        off: Math.abs(((((angle + 180) % 360) + 360) % 360) - 180),
        rise: (Math.asin(d[2]) * 180) / PI,
      };
    });
  let edge = [],
    order = (a, b) => a.rise - b.rise;
  if (Math.abs(to) < 90) {
    const top = seen.filter((q) => q.rise >= place.rise),
      half = top.reduce((sum, q) => max(sum, Math.abs(q.p[0] - centre[0])), 0),
      // not so far out that the line would only touch the side of the head
      aside = max(-OUTMOST, min(OUTMOST, 0.9 * sin((to * PI) / 180))) * half;
    for (let span = 0.007; edge.length < 6 && span < 0.2; span *= 1.5)
      edge = top.filter((q) => Math.abs(q.p[0] - centre[0] - aside) < span);
    // first along the way over the head: the forehead is upright, so not just the foremost
    const way = ({ p: q }) => Math.atan2(q[2] - centre[2], centre[1] - q[1]);
    order = (a, b) => way(a) - way(b);
  } else
    for (let span = 4; edge.length < 4 && span < 180; span *= 1.6)
      edge = seen.filter((q) => q.off < span && q.rise >= place.rise);
  if (!edge.length) edge = seen;
  const { p, n } = edge.sort(order)[0];
  let line = cross([1, 0, 0], unit(n));
  line = unit(hypot(...line) > 0.2 ? line : beside([0, 1, 0], n));
  if (line[1] + line[2] < 0) line = line.map((x) => -x);
  // its first hair stands a little before the others, so that none covers it
  return { root: plus(p, line, wide / 2 - AHEAD), normal: unit(n), line };
}

/**
 * How far out from `p`, along `n`, the hair below or across it reaches. `points`: all guides,
 * of which the first `rows` are the other hair.
 */
function hair_above(points, rows, p, n, near) {
  let top = 0;
  // guides have few points, far apart: look between them too
  for (let at = 0; at < rows * SEGS * 3; at++) {
    const part = at % 3,
      seg = (at - part) / 3,
      i = (seg + Math.floor(seg / SEGS)) * 3,
      f = part / 3,
      x = points[i] * (1 - f) + points[i + 3] * f - p[0],
      y = points[i + 1] * (1 - f) + points[i + 4] * f - p[1],
      z = points[i + 2] * (1 - f) + points[i + 5] * f - p[2],
      high = x * n[0] + y * n[1] + z * n[2];
    if (high < top - 0.02 || high > 0.075) continue;
    const beside = x * x + y * y + z * z - high * high;
    if (beside > near * near) continue;
    // a lock is thickest along its middle; at the limits it fades, as a step would make the
    // ribbon jump when either of them moves
    const off = beside / (near * near),
      counts = (1 - smooth(0.6, 1, off)) * (1 - smooth(0.055, 0.075, high));
    top = max(top, (high + OVER * (1 - off)) * counts);
  }
  return top;
}

/** Points along the forehead, from the docent's right to its left. */
function brow_line({ surface, centre, radius: R, brow_z }) {
  const z = brow_z - 0.32 * R; // just above the eyebrows
  return Array.from({ length: 9 }, (_, i) => {
    const x = centre[0] + (i / 4 - 1) * 0.6 * R;
    let best = null;
    for (const p of surface.p)
      if (
        Math.abs(p[0] - x) < 0.09 * R &&
        Math.abs(p[2] - z) < 0.09 * R &&
        (!best || p[1] < best[1])
      )
        best = p;
    return best ? [x, best[1], z] : [x, centre[1] - R, z];
  });
}
const on_line = (line, t) => {
  const at = min(1, max(0, t)) * (line.length - 1),
    i = min(line.length - 2, Math.floor(at));
  return mix(line[i], line[i + 1], at - i);
};

/**
 * Bends the swatch's guides (rows `first` to `first + count`) in place. The first of
 * them holds where the hair's own rules would lay it. `seconds` runs on without
 * end; it keeps the ribbon alive between movements.
 */
export function pose_swatch(swatch, points, normals, values, seconds = 0) {
  const { first, count, body, line, wide, layer, seed = 0 } = swatch,
    { centre, radius: R } = body;
  const middle = Array.from({ length: HAIR_POINTS }, (_, s) => {
    const i = (first * HAIR_POINTS + s) * 3;
    return [points[i], points[i + 1], points[i + 2]];
  });
  const root = middle[0],
    n0 = swatch.normal;
  let dirs = middle.slice(1).map((p, i) => minus(p, middle[i]));
  const step = dirs.reduce((sum, d) => sum + hypot(...d), 0) / SEGS;
  dirs = dirs.map(unit);
  const bend = (to, by) => {
    dirs = dirs.map((d, i) => unit(mix(d, to[i], by)));
  };
  const each = (get) => dirs.map((_, i) => get((i + 1) / SEGS));

  const wipe = min(1, max(0, values.swatchWipe ?? 0)),
    drape = min(1, max(0, values.swatchDrape ?? 0)),
    side = root[0] < centre[0] - 0.004 ? -1 : 1; // its own side of the head
  let way = [0, 0, 0];
  for (const [name, v] of Object.entries(WAYS))
    if (values[name]) way = plus(way, v, values[name]);
  // the flick that ends a wipe
  const flick = smooth(0.74, 0.84, wipe) * (1 - smooth(0.86, 1, wipe));
  way = plus(way, unit([-side * 0.7, -0.8, 0.35]), flick);
  const pull = min(1, hypot(...way)),
    held = smooth(0.02, 0.2, wipe) * (1 - smooth(0.76, 0.9, wipe)),
    near_skin = max(held, drape);

  if (pull > 0.001) {
    const goal = unit(way),
      over = Math.abs(goal[2]) > 0.8 ? [0, 1, 0] : [0, 0, 1],
      bow = beside(over, goal);
    // up off the head, then on its way in one long S: a plume, never a horn
    bend(
      each((t) =>
        unit(
          plus(
            mix(n0, goal, smooth(0, 0.5, t)),
            bow,
            0.6 * sin(2 * PI * (t - 0.12)) * smooth(0.1, 0.5, t),
          ),
        ),
      ),
      pull,
    );
  }
  /** Walks from the root by `aim(p, s)`, over the skin. */
  const walk = (aim, off, over_ears) => {
    const to = [];
    let p = root;
    for (let s = 1; s < HAIR_POINTS; s++) {
      const next = plus(p, aim(p, s), step);
      body.settle(next, off, true, over_ears);
      const dir = unit(minus(next, p));
      to.push(dir);
      p = plus(p, dir, step);
    }
    return to;
  };
  if (held > 0.001) {
    swatch.brow ??= brow_line(body);
    const spot = on_line(
      swatch.brow,
      0.5 + side * (0.5 - smooth(0.16, 0.76, wipe)),
    );
    bend(
      walk((p, s) => {
        // the tip is on the brow; what is left of the length arches over it
        const gap = minus(spot, p),
          left = step * (HAIR_POINTS - s),
          slack = sqrt(max(0, left * left - dot(gap, gap)));
        return unit(plus(gap, unit([side * 0.35, -0.45, 0.8]), 0.8 * slack));
      }, 0.005),
      held,
    );
  }
  if (drape > 0.001) {
    // over the top of the ear on its own side, and down in front of it
    const ear = body.ears.find(({ c }) => c[0] * side > 0) ?? body.ears[0],
      { c, r } = ear;
    const stops = [
      [c[0] + side * r[0] * 0.2, c[1] - r[1] * 0.25, c[2] + r[2] * 1.35],
      [c[0] + side * r[0] * 1.5, c[1] - r[1] * 0.45, c[2] + r[2] * 0.4],
      [c[0] + side * r[0] * 1.3, c[1] - r[1] * 0.5, c[2] - r[2] * 2.5],
    ];
    let next = 0;
    bend(
      walk(
        (p) => {
          while (
            next < stops.length - 1 &&
            hypot(...minus(stops[next], p)) < step * 0.8
          )
            next += 1;
          return unit(minus(stops[next], p));
        },
        0.006,
        true,
      ),
      drape,
    );
  }

  // -- alive: hardly more than the hair round it, but now and then, or when asked,
  // a wave runs out along it
  const free = 1 - 0.8 * near_skin,
    turn = (seconds + seed * 1.6) % EVERY,
    whim = smooth(0, 0.7, turn) * (1 - smooth(1.9, 3, turn)),
    ripple = free * max(0.6 * whim, min(1, values.swatchRipple ?? 0));
  dirs = dirs.map((d, i) => {
    const t = (i + 1) / SEGS,
      e1 = beside(Math.abs(d[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1], d),
      e2 = cross(e1, d),
      wave = ripple * smooth(0.05, 0.4, t);
    return unit(
      plus(
        plus(
          d,
          e2,
          0.07 * free * t * sin(1.3 * seconds + seed - 2 * t) +
            0.3 * wave * sin(3.4 * seconds + seed - 5 * t),
        ),
        e1,
        0.62 * wave * sin(5.2 * seconds - 7.5 * t),
      ),
    );
  });

  // hair bends, it does not fold
  for (let pass = 0; pass < 2; pass++)
    dirs = dirs.map((d, i) =>
      unit(
        plus(
          plus(d, dirs[max(0, i - 1)], 0.5),
          dirs[min(SEGS - 1, i + 1)],
          0.5,
        ),
      ),
    );

  // -- walk it out, clear of the head and on top of the other hair
  const rides = max(0, 1 - pull) * (1 - near_skin),
    near = 0.026;
  let raised = 0;
  const path = [root],
    out = [n0],
    span = [line];
  dirs.forEach((d, i) => {
    const t = (i + 1) / SEGS,
      p = plus(path[i], d, step),
      // over other hair it stays on top; on bare skin, below the root, it lies close
      bare = near_skin * smooth(0, 0.022, root[2] - p[2]),
      off =
        layer * (1 - 0.75 * held) * smooth(0, 0.22, t) * (1 - bare) +
        0.005 * bare,
      n = body.settle(p, off, true, drape > 0.5);
    if (rides > 0.01) {
      // up over the hair it crosses, and gently down behind it
      const up = hair_above(points, first, p, n, near);
      raised = max(up, raised - 0.35 * step) * rides * smooth(0, 0.16, t);
      for (let k = 0; k < 3; k++) p[k] += n[k] * raised;
      // the head grows wider behind the brow: go over it, not round it
      const want = plus(path[i], d, step),
        pushed = dot(minus(p, want), n),
        over = [0, n[1], n[2]],
        steep = max(0.3, dot(over, over)),
        up_and_over = plus(want, over, pushed / steep);
      for (let k = 0; k < 3; k++) p[k] += (up_and_over[k] - p[k]) * rides;
    }
    const went = unit(minus(p, path[i]));
    path.push(plus(path[i], went, step));
    // the row runs with the hair, so the ribbon turns over at its root and then lies
    // flat on what is under it; held free it keeps the face it has
    let face = beside(span[i], went);
    const flat = cross(n, went);
    swatch.hand ??= dot(flat, plus(line, [1e-3, 0, 0])) < 0 ? -1 : 1;
    const lying = max(near_skin, 1 - pull) * smooth(0, 0.25, t);
    face = unit(
      mix(
        face,
        flat.map((x) => x * swatch.hand),
        lying,
      ),
    );
    span.push(face);
    // away from the head, whichever way round the row runs: other hair goes under it by this
    out.push(unit(cross(went, face)).map((x) => x * swatch.hand));
  });
  // what it lies over is uneven: it bends over that, and does not crumple; as long as before
  const even = 0.5 * rides * (1 - ripple);
  for (let pass = 0; pass < 3 && even > 0.01; pass++) {
    const between = (list, k) => mix(list[k - 1], list[min(SEGS, k + 1)], 0.5);
    const [way, faces, sides] = [path, out, span].map((list) => [...list]);
    for (let s = 1; s < HAIR_POINTS; s++) {
      if (s < SEGS) path[s] = mix(way[s], between(way, s), even);
      out[s] = unit(mix(faces[s], between(faces, s), even));
      span[s] = unit(mix(sides[s], between(sides, s), even));
    }
  }
  const ways = path.slice(1).map((p, k) => unit(minus(p, path[k])));
  ways.forEach((d, k) => (path[k + 1] = plus(path[k], d, step)));
  for (let row = 0; row < count; row++) {
    const off = (row / (count - 1) - 0.5) * wide;
    for (let s = 0; s < HAIR_POINTS; s++) {
      const i = ((first + row) * HAIR_POINTS + s) * 3,
        // it narrows a little toward the tip
        by = off * (1 - 0.45 * smooth(0.5, 1, s / SEGS));
      points.set(plus(path[s], span[s], by), i);
      normals.set(out[s], i);
    }
  }
}
