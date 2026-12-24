/**
 * The swatch: a ribbon of vibrant hair in the colour of a docent's torch, won by
 * serving a torch room (game/characters/docents/swatches.json, ADR-0029). It grows
 * from one thin row, set front to back, among the ordinary hair, is as long as that
 * hair, and lives a life of its own: always a little in motion, first to act, able to
 * point, wipe the brow, lie over an ear, glow and sparkle. All of it is worked out
 * here, moment by moment, for whatever head and hair it sits on.
 *
 * Axes as in the kit: x the docent's left, -y front, z up, metres.
 */
import { HAIR_POINTS, smooth } from "./KitMath.js";

const SEGS = HAIR_POINTS - 1;
/** Guide curves side by side across the ribbon. */
export const RIBBON_ROWS = 5;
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
 * Where the row stands: the middle of it, the skin's normal and the line of the row,
 * front to back. `roots`: points where hair grows, `skin`: the nearest skin to a point.
 */
export function swatch_row(place, turn, centre, roots, skin) {
  const a = ((place.turn + turn) * PI) / 180,
    e = (place.rise * PI) / 180;
  const aim = [sin(a) * cos(e), -cos(a) * cos(e), sin(e)];
  // the nearest place where hair does grow, whatever the shape of the hairline
  let at = aim,
    near = -Infinity;
  for (const p of roots) {
    const d = unit(minus(p, centre)),
      x = dot(d, aim);
    if (x > near) {
      near = x;
      at = d;
    }
  }
  const back = [0, 1, 0.25];
  if (near < 0.995) at = unit(plus(at, beside(back, at), 0.09)); // off the edge, into the hair
  const reach = hypot(...minus(roots[0], centre)),
    { p, n } = skin(plus(centre, at, reach));
  return { root: p, normal: n, line: beside(back, n) };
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

  // it never lies buried: up through the other hair first, then along it
  dirs = dirs.map((d, i) =>
    unit(plus(d, n0, 1.1 * (1 - smooth(0.1, 0.75, (i + 1) / SEGS)))),
  );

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

  // -- alive: a slow wave runs out along it, and more of it the freer it is
  const calm = 1 - 0.75 * near_skin,
    beat = seconds * 1.9 + seed;
  dirs = dirs.map((d, i) => {
    const t = (i + 1) / SEGS,
      e1 = beside(Math.abs(d[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1], d),
      e2 = cross(e1, d),
      far = calm * t ** 1.1;
    return unit(
      plus(
        plus(d, e2, 0.34 * far * sin(beat - 3.1 * t)),
        e1,
        0.24 * far * sin(0.73 * beat - 2.3 * t + 1.3) + 0.14 * far,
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
      n = body.settle(p, off, true, drape > 0.5),
      went = unit(minus(p, path[i]));
    path.push(plus(path[i], went, step));
    // the ribbon keeps its face as it goes, with a slow turn of its own
    let face = beside(span[i], went);
    const twist = (0.16 + 0.12 * sin(0.61 * beat - 2 * t)) * calm;
    face = unit(
      plus(
        face.map((x) => x * cos(twist)),
        cross(went, face),
        sin(twist),
      ),
    );
    if (near_skin > 0.01) {
      // lying on skin it lies flat
      const flat = cross(n, went);
      face = unit(
        mix(
          face,
          dot(flat, face) < 0 ? flat.map((x) => -x) : flat,
          near_skin * 0.8,
        ),
      );
    }
    span.push(face);
    out.push(unit(cross(went, face)));
  });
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
