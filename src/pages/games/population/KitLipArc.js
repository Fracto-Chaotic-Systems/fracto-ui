/**
 * The lips lie on the teeth, and these stand in an arch. The model's face is almost a plane under the nose, and its smile
 * draws the corners of the mouth out to the sides within that plane, as if the skin were rubber. Here the lips stretch only a little, and
 * run along an arch before the teeth, each docent's own: so in a smile the corners go back toward the ears more than apart, and the
 * skin about the mouth goes with them. Lengths are those of the kit's own face, in metres, x to the docent's left, y to the back, z up.
 */
import { smooth } from "./KitMath.js";
import { lining_of, lip_edges } from "./KitMouth.js";

const { abs, atan2, cos, floor, hypot, max, min, sin, PI } = Math;

const SIDE = 0.006; // so far the lips are from the teeth at the sides; in the middle, as far as they are
const DEEP = 1.45; // the arch of the teeth: its depth, in shares of half its width
// what goes along, by its place on the kit's face: whole; no more
const UP = [1.07, 1.108],
  DOWN = [1.05, 1.0],
  OUT = [0.034, 0.09],
  BACK = [-0.145, -0.095];
const FORWARD = 0.012; // the most that the corners come forward again for that
const GIVES = 0.4; // skin is elastic: of what a movement would lengthen the lips, so much remains
// the skin over the teeth and gums is at least so thick; not on the lips themselves, that part before them
const THICK = 0.0025;
const LIPS = [0.003, 0.009];
const STEPS = 60;
const TURN = PI / 30, // the wall of teeth is measured in cells of this angle
  HIGH = 0.003; // and this height
const known = new WeakMap();

/** The skin that goes with the lips: vertex and how much. */
function about(part) {
  if (!known.has(part)) {
    const list = [];
    for (let i = 0; i < part.count; i++) {
      const [x, y, z] = part.position.subarray(i * 3, i * 3 + 3),
        much =
          (1 - smooth(...UP, z)) *
          smooth(DOWN[1], DOWN[0], z) *
          (1 - smooth(...OUT, abs(x))) *
          (1 - smooth(...BACK, y));
      if (much > 0.001) list.push([i, much]);
    }
    known.set(part, list);
  }
  return known.get(part);
}

/** Where on an arch, half `wide` and `deep`, a way of some length from its middle ends: [to the side, back]. */
function way_round(wide, deep) {
  const at = [[0, 0, 0]];
  for (let k = 1; k <= STEPS; k++) {
    const turn = (k / STEPS) * (PI / 2),
      p = [wide * sin(turn), deep * (1 - cos(turn))],
      [x, y, way] = at.at(-1);
    at.push([...p, way + hypot(p[0] - x, p[1] - y)]);
  }
  return (way) => {
    const k = max(
        1,
        at.findIndex(([, , end]) => end >= way),
      ),
      [a, b] = [at[k - 1], at[k]],
      t = min(1, max(0, (way - a[2]) / (b[2] - a[2])));
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
}

/** The teeth of one docent: how wide their arch is, where its middle is, and how far out they reach there, by angle and height. */
export function arch_of(teeth) {
  if (!teeth?.length) return null;
  let [half, front] = [0, Infinity];
  for (let i = 0; i < teeth.length; i += 3) {
    half = max(half, abs(teeth[i]));
    front = min(front, teeth[i + 1]);
  }
  const back = front + half * DEEP,
    cells = new Map(),
    key = (a, z) => a * 100003 + z;
  for (let i = 0; i < teeth.length; i += 3) {
    const [x, y, z] = [abs(teeth[i]), back - teeth[i + 1], teeth[i + 2]],
      [a, h] = [floor(atan2(x, y) / TURN), floor(z / HIGH)],
      r = hypot(x, y);
    // with the cells about it, as the teeth are coarse
    for (let da = -1; da <= 1; da++)
      for (let dh = -1; dh <= 1; dh++) {
        const at = key(abs(a + da), h + dh);
        if (r > (cells.get(at) ?? 0)) cells.set(at, r);
      }
  }
  const reach = (angle, z) => {
    const [a, h] = [angle / TURN - 0.5, z / HIGH - 0.5],
      [a0, h0] = [floor(a), floor(h)];
    let sum = 0;
    for (const da of [0, 1])
      for (const dh of [0, 1])
        sum +=
          (cells.get(key(abs(a0 + da), h0 + dh)) ?? 0) *
          (da ? a - a0 : 1 - a + a0) *
          (dh ? h - h0 : 1 - h + h0);
    return sum;
  };
  return { half, back, reach };
}

/** Keeps the skin before the teeth. Changes `skin`. */
export function cover_teeth(part, arch, skin, scale) {
  const depth = lining_of(part);
  for (const [i] of about(part)) {
    const d = depth.get(i);
    if (d > 0) continue;
    const [x, y] = [skin[i * 3], arch.back - skin[i * 3 + 1]],
      r = hypot(x, y),
      lacks = arch.reach(atan2(abs(x), y), skin[i * 3 + 2]) + THICK * scale - r;
    if (lacks <= 0) continue;
    const by = (lacks / r) * (d === undefined ? 1 : smooth(...LIPS, -d));
    skin[i * 3] += x * by;
    skin[i * 3 + 1] -= y * by;
  }
}

/**
 * Lays the lips on the arch of the teeth. Changes `skin`; `arch`: of the same docent, as large as that. `much`: 1 is all the way there.
 * `before`: the skin at rest, from which this one has moved; the lips do not get much longer than they are there.
 */
export function lay_lips(part, arch, skin, scale, { much = 1, before } = {}) {
  const { upper } = lip_edges(part);
  if (!arch || upper.length < 3) return;
  const rest = part.position,
    front = min(...upper.map((i) => skin[i * 3 + 1])),
    gap = SIDE * scale,
    along = way_round(arch.half + gap, arch.half * DEEP + gap);
  // from the middle to the corner: how far along each vertex is
  const ways = (row, side, of) => {
    const first = min(...upper.map((i) => of[i * 3 + 1]));
    let way = 0,
      last = null;
    return row.map((i) => {
      const p = [of[i * 3] * side, max(first, of[i * 3 + 1])];
      // the middle of the lip is drawn in a little: no way of its own
      way += last ? hypot(p[0] - last[0], p[1] - last[1]) : p[0];
      last = p;
      return way;
    });
  };
  const sides = [1, -1].map((side) => {
    const row = upper
        .filter((i) => rest[i * 3] * side > -1e-6)
        .sort((a, b) => (rest[a * 3] - rest[b * 3]) * side),
      way = ways(row, side, skin),
      own = before ? ways(row, side, before).at(-1) : way.at(-1),
      longer = max(0, way.at(-1) / own - 1),
      by = (1 + GIVES * longer) / (1 + longer),
      end = rest[row.at(-1) * 3] * side;
    // place on the kit's face, and what lacks there
    return row.map((i, k) => {
      const [x, y] = along(way[k] * by),
        at = rest[i * 3] * side,
        // a shorter mouth lies further forward; its middle stays
        least = by < 1 ? -FORWARD * scale * smooth(0.3, 0.8, at / end) : 0;
      return [
        at,
        min(0, x - skin[i * 3] * side) * side,
        max(least, front + y - skin[i * 3 + 1]),
      ];
    });
  });
  const lacks = (x) => {
    const list = sides[x < 0 ? 1 : 0],
      k = list.findIndex(([at]) => at >= abs(x));
    if (k < 0) return list.at(-1).slice(1);
    if (!k) return list[0].slice(1);
    const [a, b] = [list[k - 1], list[k]],
      t = (abs(x) - a[0]) / (b[0] - a[0] || 1);
    return [1, 2].map((c) => a[c] + (b[c] - a[c]) * t);
  };
  for (const [i, by] of about(part)) {
    const [dx, dy] = lacks(rest[i * 3]);
    skin[i * 3] += dx * by * much;
    skin[i * 3 + 1] += dy * by * much;
  }
  cover_teeth(part, arch, skin, scale);
}
