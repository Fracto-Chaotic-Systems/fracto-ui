/**
 * The teeth of the model stand almost straight across the front, turn a corner at the canines and run straight back. A jaw is an arch.
 * This bends the rows, with the gums, the palate and the tongue, once for the kit, so that all that is made from it goes by it: the front
 * teeth and the last ones stay where they are, and what is between them comes in round the curve.
 * And it raises them, upper and lower alike, so far that the upper lip hides the gums when it goes up in a smile; for that, each docent's by its own lip.
 * The tongue lies down behind the lower teeth.
 * Lengths are those of the kit's own face, in metres, x to the docent's left, y to the back.
 */
import { smooth } from "./KitMath.js";
import { lip_edges } from "./KitMouth.js";

const { abs, hypot, max, min } = Math;

const BACK = -0.118; // y of the last teeth; from here back nothing changes
const HALF = 0.0337; // from there to the middle of the rows: to the side
const DEEP = 0.049; // and to the front
// |x / HALF| ^ n + |y / DEEP| ^ n = 1: an ellipse for 2, more of a box above that
const MODEL = 2.8;
const JAW = 2;
const BENT = ["teeth", "tongue"];
// the tongue lay as high as the biting edges, and showed between the rows like gum: its front lies lower, and a little back
const TONGUE = { from: [-0.09, -0.135], down: 0.0055, back: 0.003 };
// the tips of the upper front teeth, on the kit's own face
const TIPS = { x: 0.01, y: -0.15, z: [1.064, 1.0665] };
const RAISED = 0.0019; // so much all go up whose lip ends at the tips of these teeth,
const EACH = 1.5; // and so much more for each metre that it ends higher: a high lip also shows more in a smile
const LIMITS = [0.001, 0.0035];
const tips = new WeakMap();

/** How much nearer to the middle a point comes that is so far to the side and to the front. */
export function arch_share(x, y) {
  const size = (n) => (abs(x / HALF) ** n + abs(y / DEEP) ** n) ** (1 / n) || 1;
  return y > 0 ? size(MODEL) / size(JAW) : 1;
}

/** Bends the rows of teeth of a kit that is just read. */
export function bend_teeth(kit) {
  for (const name of BENT) {
    const position = kit.parts[name]?.position;
    if (!position) continue;
    // the kit's own numbers may be shared
    const own = Float32Array.from(position);
    for (let i = 0; i < own.length; i += 3) {
      const [x, y] = [own[i], BACK - own[i + 1]];
      if (y <= 0 || !hypot(x, y)) continue;
      const by = arch_share(x, y);
      own[i] = x * by;
      own[i + 1] = BACK - y * by;
    }
    if (name === "tongue")
      for (let i = 0; i < own.length; i += 3) {
        const much = 1 - smooth(TONGUE.from[1], TONGUE.from[0], own[i + 1]);
        own[i + 1] += TONGUE.back * much;
        own[i + 2] -= TONGUE.down * much;
      }
    kit.parts[name].position = own;
  }
  return kit;
}

/** How far the teeth of one docent go up. `parts`: as its genes have shaped them, not scaled yet. */
export function teeth_rise(kit, parts) {
  const { body, teeth } = kit.parts;
  if (!body || !parts.teeth) return 0;
  if (!tips.has(teeth)) {
    const list = [];
    for (let i = 0; i < teeth.count; i++) {
      const [x, y, z] = teeth.position.subarray(i * 3, i * 3 + 3);
      if (abs(x) < TIPS.x && y < TIPS.y && z > TIPS.z[0] && z < TIPS.z[1])
        list.push(i);
    }
    tips.set(teeth, list);
  }
  const own = tips.get(teeth),
    lip = lip_edges(body).upper.filter(
      (i) => abs(body.position[i * 3]) < TIPS.x,
    ),
    height = (list, of) =>
      list.reduce((sum, i) => sum + of[i * 3 + 2], 0) / list.length;
  if (!own.length || !lip.length) return 0;
  const over = height(lip, parts.body) - height(own, parts.teeth);
  return min(LIMITS[1], max(LIMITS[0], RAISED + EACH * over));
}

/** Raises the teeth, with gums and tongue. Changes `parts`. */
export function raise_teeth(kit, parts) {
  const up = teeth_rise(kit, parts);
  if (up)
    for (const name of BENT)
      for (let i = 2; i < (parts[name]?.length ?? 0); i += 3)
        parts[name][i] += up;
}
