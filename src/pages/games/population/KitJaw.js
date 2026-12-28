/**
 * The chin and the edge of the jaw have the shape of the bone, and only thin skin over it: a smile draws at the cheeks and the lips, not at them. The model's
 * smile lifted the skin on both sides of the chin and drew it in, but not in the middle, and so made every chin pointed.
 * And when the mouth opens, the bone turns in one piece, as the lower teeth do; the model's skin stayed behind beside the chin. It goes with the bone here.
 * Lengths are those of the kit's own face, in metres, x to the docent's left, y to the back, z up.
 */
import { dense_change } from "./KitFile.js";
import { smooth } from "./KitMath.js";

const { abs, atan2, hypot, PI } = Math;

const MIDDLE = -0.06; // y of the middle of the head
// the lower edge of the jaw, round the face: degrees from the front, height
const EDGE = [
  [0, 1.019],
  [20, 1.021],
  [30, 1.023],
  [40, 1.028],
  [50, 1.036],
  [60, 1.046],
  [70, 1.056],
  [90, 1.07],
];
const OVER = [0.015, 0.032]; // so far above it the skin lies on the bone; is free
// of that skin, what turns with the bone when the mouth opens: whole; no more
const FRONT = [55, 80], // degrees from the front: further back it hangs between jaw and neck
  UNDER = [0.08, 0.055]; // metres from the middle of the head: under the chin likewise
const known = new WeakMap(),
  bones = new WeakMap(),
  opens = new WeakMap();

const edge_at = (turn) => {
  const k = EDGE.findIndex(([at]) => at >= turn);
  if (k < 0) return EDGE.at(-1)[1];
  if (!k) return EDGE[0][1];
  const [a, b] = [EDGE[k - 1], EDGE[k]];
  return a[1] + ((b[1] - a[1]) * (turn - a[0])) / (b[0] - a[0]);
};

/** For each vertex of the skin: how firmly it lies on the jaw, 0 to 1. */
export function on_jaw(part) {
  if (!known.has(part)) {
    known.set(
      part,
      Float32Array.from({ length: part.count }, (_, i) => {
        const [x, y, z] = part.position.subarray(i * 3, i * 3 + 3),
          turn = (atan2(abs(x), MIDDLE - y) * 180) / PI;
        return 1 - smooth(...OVER, z - edge_at(turn));
      }),
    );
  }
  return known.get(part);
}

/** Leaves the skin on the jaw where it was. Changes `moved`; `body`: before. */
export function hold_jaw(part, body, moved) {
  on_jaw(part).forEach((firm, i) => {
    if (firm)
      for (let k = i * 3; k < i * 3 + 3; k++)
        moved[k] += (body[k] - moved[k]) * firm;
  });
}

/** How the lower jaw goes when the mouth opens: for a place on the kit's face [y, z], its way [y, z]. From the lower teeth, near the middle; null without. */
export function jaw_turn(kit) {
  const { teeth } = kit.parts;
  if (!teeth?.morphs?.jawOpen) return null;
  if (!bones.has(teeth)) {
    const move = dense_change(teeth.morphs.jawOpen, teeth.count),
      rows = [];
    for (let i = 0; i < teeth.count; i++) {
      const [dx, dy, dz] = move.subarray(i * 3, i * 3 + 3);
      if (hypot(dx, dy, dz) > 1e-3 && abs(teeth.position[i * 3]) < 0.008)
        rows.push([
          teeth.position[i * 3 + 1],
          teeth.position[i * 3 + 2],
          dy,
          dz,
        ]);
    }
    bones.set(teeth, rows.length > 2 ? turn_of(rows) : null);
  }
  return bones.get(teeth);
}

/** The turn and shift in a plane that fits best: rows of [y, z, dy, dz]. */
function turn_of(rows) {
  const mean = (c) => rows.reduce((sum, row) => sum + row[c], 0) / rows.length,
    [y, z, dy, dz] = [0, 1, 2, 3].map(mean);
  let [along, across] = [0, 0];
  for (const row of rows) {
    const a = [row[0] - y, row[1] - z],
      b = [a[0] + row[2] - dy, a[1] + row[3] - dz];
    along += a[0] * b[0] + a[1] * b[1];
    across += a[0] * b[1] - a[1] * b[0];
  }
  const size = hypot(along, across) || 1,
    [c, s] = [along / size, across / size];
  return ([p, q]) => [
    dy + (c - 1) * (p - y) - s * (q - z),
    dz + s * (p - y) + (c - 1) * (q - z),
  ];
}

/** The opening of the mouth as the skin of one docent takes part in it, in place of the model's: { jawOpen }, or nothing. */
export function jaw_moves(kit, { gain, scale }) {
  const part = kit.parts.body,
    turn = jaw_turn(kit);
  if (!turn || !part.morphs?.jawOpen) return {};
  if (!opens.has(part)) {
    const firm = on_jaw(part),
      move = dense_change(part.morphs.jawOpen, part.count).slice();
    for (let i = 0; i < part.count; i++) {
      if (!firm[i]) continue;
      const [x, y, z] = part.position.subarray(i * 3, i * 3 + 3),
        out = [abs(x), MIDDLE - y],
        by =
          firm[i] *
          (1 - smooth(...FRONT, (atan2(...out) * 180) / PI)) *
          smooth(UNDER[1], UNDER[0], hypot(...out)),
        [dy, dz] = turn([y, z]);
      move[i * 3 + 1] += (dy - move[i * 3 + 1]) * by;
      move[i * 3 + 2] += (dz - move[i * 3 + 2]) * by;
    }
    opens.set(part, move);
  }
  return {
    jawOpen: opens.get(part).map((d, k) => d * gain[Math.floor(k / 3)] * scale),
  };
}
