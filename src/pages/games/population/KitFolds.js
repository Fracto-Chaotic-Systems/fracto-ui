/**
 * How cloth gathers beside a tight sash. Small folds crowd at the edge; every second or third is
 * a long one, a wave that carries on into the loose cloth, and the small and middling ones between
 * lean over and run into it. No two docents gather alike, for two reasons: how the sash was
 * put on (chance, always the same for one docent) and the docent's own shape (where much cloth
 * is drawn in, the folds are closer, higher and longer). Lengths in metres, angles in radians.
 *
 * Cloth that hangs, the skirt, does not stop there (`drape`, `hang`). Each wave is one fold from the sash to the
 * hem: it begins as high and narrow as it was gathered and grows all the way down. Some run together, and
 * lower down there are a few of the cloth's own.
 */
import { smooth } from "./KitMath.js";

const { cos, sin, exp, max, min, abs, sqrt, round, PI } = Math;
const TURN = 2 * PI;
// from and to: height, half width and length
const SIZES = {
  small: {
    high: [0.0045, 0.008],
    wide: [0.0038, 0.0052],
    long: [0.014, 0.032],
  },
  middle: {
    high: [0.0065, 0.0105],
    wide: [0.0048, 0.0066],
    long: [0.036, 0.065],
  },
  large: { high: [0.011, 0.016], wide: [0.0062, 0.009], long: [0.09, 0.17] },
};
export const LONGEST = 0.19;
const SPACE = 0.03; // from one fold to the next, about
const USUAL = 0.012; // cloth drawn in, about

/** Chance that is always the same for the same name. */
export function chance_of(name) {
  let seed = 2166136261;
  for (const letter of String(name))
    seed = Math.imul(seed ^ letter.codePointAt(0), 16777619);
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The folds on one side of a sash. `slack(a)`: how much cloth is drawn in, in that direction;
 * `radius`: of the waist; `tied`: where the knot is; `uneven`: 0, or up to 1 for folds that differ more
 * in size and lie now close together, now far apart.
 */
export function gather(random, { slack, radius, tied = 0, uneven = 0 }) {
  const between = ([a, b]) => a + (b - a) * random();
  // how this sash was put on
  const pushed = random() * TURN, // cloth ended up bunched on this side
    bunched = 0.15 + 0.4 * random(),
    twist = (random() - 0.5) * 0.5, // and was dragged round a little
    grip = 0.85 + 0.3 * random();
  const out = [];
  let a = random() * TURN,
    until = 1 + round(random() * 2);
  const end = a + TURN;
  while (a < end) {
    const much = min(1.5, max(0.6, slack(a) / USUAL)),
      size = until <= 0 ? "large" : random() < 0.42 ? "middle" : "small",
      { high, wide, long } = SIZES[size],
      full = sqrt(much) * grip * (1 + uneven * (random() * 0.8 - 0.2));
    out.push({
      a,
      size,
      high: between(high) * full,
      wide: between(wide) * (0.9 + 0.2 * random()),
      long: min(LONGEST, between(long) * (size === "large" ? full : 1)),
      slant: twist + (random() - 0.5) * 0.35,
      // a wave is never straight
      bend: size === "large" ? (random() - 0.5) * 0.022 : 0,
      turns: 0.7 + 0.8 * random(),
      steep: random() < 0.5 ? -1 : 1, // a fold leans over to one side
      feeds: 0,
    });
    until = until <= 0 ? 1 + round(random()) : until - 1;
    const near_knot = exp(
      -(((a - tied - TURN * round((a - tied) / TURN)) / 0.45) ** 2),
    );
    a +=
      ((SPACE / radius) *
        (0.6 + 0.85 * random()) *
        (uneven ? 1 + uneven * (random() < 0.25 ? 0.6 : -0.45) : 1) *
        (1 - bunched * (1 - 0.45 * uneven) * cos(a - pushed)) *
        (1 - 0.25 * near_knot)) /
      sqrt(much);
  }
  // the last gap is whatever was left: share it out
  const stretch = TURN / (a - out[0].a),
    start = out[0].a;
  for (const fold of out) fold.a = start + (fold.a - start) * stretch;
  // the lesser folds run into the nearest wave
  const waves = out.filter((fold) => fold.size === "large");
  for (const fold of out) {
    if (fold.size === "large" || !waves.length) continue;
    let best = Infinity;
    for (const wave of waves) {
      const d = wave.a - fold.a,
        gap = (d - TURN * round(d / TURN)) * radius;
      if (abs(gap) < abs(best)) best = gap;
    }
    if (abs(best) < 0.09)
      fold.feeds = best * (fold.size === "middle" ? 0.75 : 0.4);
  }
  return out;
}

/**
 * How far the cloth rises in direction `a`, `off` the sash, and how deep in the crease beside a
 * fold that is (0 to 1): [rise, crease].
 */
export function rise(folds, a, off, radius) {
  let sum = 0,
    crease = 0;
  for (const {
    a: at,
    size,
    high,
    wide,
    long,
    slant,
    bend,
    turns,
    feeds,
    steep,
  } of folds) {
    if (off >= long) continue;
    let d = a - at;
    d -= TURN * round(d / TURN);
    const t = off / long,
      large = size === "large",
      w = wide * (1 + (large ? 1.7 : 0.6) * t),
      s =
        d * radius -
        slant * off * (large ? 0.6 : 1) -
        bend * sin(PI * turns * t) -
        feeds * t * t * (3 - 2 * t);
    if (abs(s) > 4 * w) continue;
    // a wave is fullest a little way out, where the small ones have run into it
    const along = large
      ? (0.6 + 0.4 * smooth(0, 0.03, off)) * (1 - t * t) ** 1.5
      : (0.5 + 0.5 * smooth(0, 0.007, off)) * (1 - t) ** 1.3 * (1 + t);
    const beside = (abs(s) / w - 1.45) / (s * steep > 0 ? 0.5 : 0.65);
    crease = max(
      crease,
      min(1, along) ** 0.6 * (s * steep > 0 ? 1 : 0.4) * exp(-beside * beside),
    );
    sum +=
      high *
      along *
      (exp(-((s / w) ** 2)) -
        (large ? 0.5 : 0.34) * exp(-((s / (2.1 * w)) ** 2)));
  }
  return [sum, crease];
}

/** Angle from `b` to `a`, the short way round. */
const apart = (a, b) => a - b - TURN * round((a - b) / TURN);

/**
 * The loose folds of cloth that hangs from a sash, from its gathers (`folds`) to its hem. Each: where it
 * is at the sash (`from`) and at the hem (`to`), how high and wide it is at the hem, and what it grows out of: the
 * wave at the sash (`start`), or nothing, somewhere on the way down (`begins`, 0 at the sash, 1 at the hem).
 */
export function drape(random, folds) {
  const between = (a, b) => a + (b - a) * random(),
    waves = folds.filter((fold) => fold.size === "large"),
    count = 10 + round(random() * 3),
    gaps = Array.from({ length: count }, () => 0.5 + random()),
    all = gaps.reduce((sum, gap) => sum + gap, 0),
    out = [],
    fed = new Set();
  let a = random() * TURN;
  for (const gap of gaps) {
    let wave = null;
    for (const each of waves)
      if (!wave || abs(apart(each.a, a)) < abs(apart(wave.a, a))) wave = each;
    // most grow out of a wave; some are the cloth's own, and begin lower
    const own =
        !wave ||
        fed.has(wave) ||
        abs(apart(wave.a, a)) > 0.45 ||
        random() < 0.12,
      strong = random();
    if (!own) fed.add(wave);
    out.push({
      from: own ? a + between(-0.12, 0.12) : a + apart(wave.a, a),
      to: a,
      start: own ? null : wave,
      begins: between(0.1, 0.35),
      ends: Infinity,
      // where there is room a fold is wide; a few stand out, others hardly do
      wide: between(0.014, 0.018) * (0.7 + 0.5 * gap),
      high: 0.015 + 0.028 * strong ** 1.5 + 0.006 * gap,
      bend: between(-0.014, 0.014),
      turns: between(0.7, 1.6),
      steep: random() < 0.5 ? -1 : 1,
    });
    a += (gap / all) * TURN;
  }
  // the waves that are left run into the nearest of these
  for (const wave of waves) {
    if (fed.has(wave)) continue;
    let into = out[0];
    for (const each of out)
      if (abs(apart(each.to, wave.a)) < abs(apart(into.to, wave.a))) into = each;
    out.push({
      from: wave.a,
      to: wave.a + apart(into.to, wave.a) * 0.8,
      start: wave,
      begins: 0,
      ends: between(0.55, 0.9),
      wide: between(0.013, 0.017),
      high: between(0.009, 0.015),
      bend: between(-0.008, 0.008),
      turns: 1,
      steep: random() < 0.5 ? -1 : 1,
    });
  }
  return out;
}

/**
 * The loose folds in direction `a`, `t` of the way from the sash to the hem, `radius` from the middle:
 * [how far the cloth stands out, how deep it is in the hollow beside a fold (0 to 1)].
 */
export function hang(loose, a, t, radius) {
  let sum = 0,
    hollow = 0;
  for (const fold of loose) {
    const { from, to, start, begins, ends, wide, bend, turns, steep } = fold,
      grown = start ? smooth(0, 1, t) : smooth(begins, 1, t),
      first = start ? start.high * (0.6 + 0.4 * smooth(0, 0.12, t)) : 0,
      high =
        (first + (fold.high - first) * grown) *
        (ends === Infinity ? 1 : 1 - smooth(ends - 0.45, ends, t));
    if (high < 1e-5) continue;
    const at = from + (to - from) * smooth(0, 1, t),
      s = apart(a, at) * radius - bend * sin(PI * turns * t),
      narrow = start ? start.wide : 0.0105,
      w = narrow + (wide - narrow) * smooth(0, 0.9, t);
    if (abs(s) > 4 * w) continue;
    // one side is steeper than the other
    const x = s / (w * (s * steep > 0 ? 0.85 : 1.25));
    sum += high * (exp(-x * x) - 0.38 * exp(-((s / (2.4 * w)) ** 2)));
    hollow = max(
      hollow,
      min(1, high / 0.016) *
        (s * steep > 0 ? 1 : 0.55) *
        exp(-(((abs(x) - 1.5) / 0.6) ** 2)),
    );
  }
  // it falls in only a little: there are legs behind it
  return [sum < 0 ? -0.005 * (1 - exp(sum / 0.005)) : sum, hollow];
}

/** Folds that meet do not stack up: the height of all together, that comes near to `most` but not beyond. */
export const heaped = (height, most) =>
  height > 0 ? most * Math.tanh(height / most) : height;
