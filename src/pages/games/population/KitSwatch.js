/**
 * The swatch: one lock of vibrant colour in a docent's hair, the colour of its torch.
 * An element of its own (game/characters/docents/swatches.json): any placement goes
 * with any hairstyle. It grows by the same rules and to the same length as the hair
 * round it, but it can also point, wipe the brow, glow and sparkle. Those movements
 * are worked out here, moment by moment, for whatever head and hair it sits on.
 *
 * Axes as in the kit: x the docent's left, -y front, z up, metres.
 */
import { HAIR_POINTS, smooth } from "./KitMath.js";

const SEGS = HAIR_POINTS - 1;
const { hypot, sin, cos, min, max, PI } = Math;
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
const across_of = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/**
 * Which part of the scalp a placement covers: an oval, longer from front to back.
 * `roots`: points where hair grows. Returns a test for points on this head.
 */
export function swatch_patch(place, { turn = 0, width = 1 }, centre, roots) {
  const a = ((place.turn + turn) * PI) / 180,
    e = (place.rise * PI) / 180;
  const aim = [sin(a) * cos(e), -cos(a) * cos(e), sin(e)];
  const way = (p) => unit(minus(p, centre));
  // the nearest place where hair does grow, whatever the shape of the hairline
  let at = aim,
    near = -Infinity;
  for (const p of roots) {
    const d = way(p),
      x = dot(d, aim);
    if (x > near) {
      near = x;
      at = d;
    }
  }
  const back = [0, 1, 0.25],
    axis = () => unit(plus(back, at, -dot(back, at)));
  if (near < 0.995) at = unit(plus(at, axis(), 0.7 * place.long)); // off the edge, into the hair
  const long = axis(),
    wide = across_of(at, long);
  return (p) => {
    const d = way(p);
    if (dot(d, at) < 0.3) return false;
    return (
      (dot(d, long) / place.long) ** 2 +
        (dot(d, wide) / (place.wide * width)) ** 2 <
      1
    );
  };
}

/** Points along the forehead, from the docent's right to its left. */
function brow_line({ surface, centre, radius: R, brow_z }) {
  const z = brow_z - 0.42 * R; // just above the eyebrows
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

/** Is anything asked of the swatch that hair in general does not do? */
export const swatch_moves = (values) =>
  values.swatchWipe > 0.001 ||
  Object.keys(WAYS).some((name) => values[name] > 0.001);

/**
 * Bends the swatch's guides (rows `first` to `first + count`) in place.
 * It keeps its length whatever it does.
 */
export function pose_swatch(swatch, points, normals, clump, values) {
  const { first, count, body } = swatch,
    { centre, radius: R } = body;
  const at = (list, row, s) => {
    const i = ((first + row) * HAIR_POINTS + s) * 3;
    return [list[i], list[i + 1], list[i + 2]];
  };
  const rows = Array.from({ length: count }, (_, i) => i),
    line = Array.from({ length: HAIR_POINTS }, (_, s) => s);
  const own = rows.map((row) => line.map((s) => at(points, row, s))),
    own_n = rows.map((row) => line.map((s) => at(normals, row, s)));
  const mean = (list) =>
    list
      .reduce((sum, v) => plus(sum, v), [0, 0, 0])
      .map((x) => x / list.length);
  const middle = line.map((s) => mean(rows.map((row) => own[row][s])));
  const step =
    mean(
      rows.map((row) => [
        line
          .slice(1)
          .reduce(
            (sum, s) => sum + hypot(...minus(own[row][s], own[row][s - 1])),
            0,
          ),
        0,
        0,
      ]),
    )[0] / SEGS;
  const root = middle[0],
    n0 = unit(minus(root, centre));

  const wipe = min(1, max(0, values.swatchWipe ?? 0)),
    side = root[0] < -0.004 ? -1 : 1; // it begins on its own side of the brow
  let way = [0, 0, 0];
  for (const [name, v] of Object.entries(WAYS))
    if (values[name]) way = plus(way, v, values[name]);
  // the flick that ends a wipe
  const flick = smooth(0.74, 0.84, wipe) * (1 - smooth(0.86, 1, wipe));
  way = plus(way, unit([-side * 0.7, -0.8, 0.35]), flick);
  const pull = min(1, hypot(...way)),
    held = smooth(0.02, 0.2, wipe) * (1 - smooth(0.76, 0.9, wipe));

  let dirs = line.slice(1).map((s) => unit(minus(middle[s], middle[s - 1])));
  const start = dirs[0];
  const bend = (to, by) => {
    dirs = dirs.map((d, i) => unit(mix(d, to[i], by)));
  };
  if (pull > 0.001) {
    const goal = unit(way),
      over = Math.abs(goal[2]) > 0.8 ? [0, 1, 0] : [0, 0, 1],
      bow = unit(plus(over, goal, -dot(over, goal)));
    bend(
      line.slice(1).map((s) => {
        const t = s / SEGS;
        // up off the head, then on its way in one long S: a plume, never a horn
        return unit(
          plus(
            mix(n0, goal, smooth(0, 0.5, t)),
            bow,
            0.6 * sin(2 * PI * (t - 0.12)) * smooth(0.1, 0.5, t),
          ),
        );
      }),
      pull,
    );
  }
  if (held > 0.001) {
    swatch.brow ??= brow_line(body);
    const spot = on_line(
      swatch.brow,
      0.5 + side * (0.5 - smooth(0.16, 0.76, wipe)),
    );
    const to = [];
    let p = root;
    for (let s = 1; s < HAIR_POINTS; s++) {
      // the tip is on the brow; what is left of the length arches over it
      const gap = minus(spot, p),
        far = hypot(...gap),
        left = step * (HAIR_POINTS - s),
        slack = Math.sqrt(max(0, left * left - far * far));
      const next = plus(
        p,
        unit(plus(gap, unit([side * 0.35, -0.45, 0.8]), 0.8 * slack)),
        step,
      );
      body.settle(next, 0.005, true);
      const dir = unit(minus(next, p));
      to.push(dir);
      p = plus(p, dir, step);
    }
    bend(to, held);
  }
  const by = max(pull, held);
  // walk it out again, clear of the head
  const path = [root],
    out = [n0];
  let across = unit(
    across_of(n0, plus(dirs[SEGS - 1], [0.02, 0.01, 0.03])).map(
      (v, k) => v + start[k] * 1e-3,
    ),
  );
  dirs.forEach((d, i) => {
    const p = plus(path[i], d, step),
      n = body.settle(p, 0.004, true),
      went = unit(minus(p, path[i]));
    path.push(plus(path[i], went, step));
    across = unit(plus(across, went, -dot(across, went)));
    let free = across_of(across, went);
    if (dot(free, n0) < 0) free = free.map((v) => -v);
    out.push(unit(mix(free, n, held)));
  });
  for (const row of rows) {
    const off = minus(own[row][0], root);
    for (const s of line) {
      const t = s / SEGS,
        together = plus(path[s], off, 1 - 0.5 * smooth(0, 0.6, t)),
        p = mix(own[row][s], together, by),
        n = unit(mix(own_n[row][s], out[s], by)),
        i = ((first + row) * HAIR_POINTS + s) * 3;
      if (s) body.settle(p, 0.0025, true);
      points.set(p, i);
      normals.set(n, i);
    }
    clump[first + row] += (0.62 - clump[first + row]) * by;
  }
}
