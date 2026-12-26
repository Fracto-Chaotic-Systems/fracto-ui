/**
 * How cloth gathers beside a tight sash. Small folds crowd at the edge; every second or third is
 * a long one, a wave that carries on into the loose cloth, and the small and middling ones between
 * lean over and run into it. No two docents gather alike, for two reasons: how the sash was
 * put on (chance, always the same for one docent) and the docent's own shape (where much cloth
 * is drawn in, the folds are closer, higher and longer). Lengths in metres, angles in radians.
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
 * `radius`: of the waist; `tied`: where the knot is.
 */
export function gather(random, { slack, radius, tied = 0 }) {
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
      full = sqrt(much) * grip;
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
        (1 - bunched * cos(a - pushed)) *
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
