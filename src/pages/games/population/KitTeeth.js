/**
 * The teeth of the model stand almost straight across the front, turn a corner at the canines and run straight back. A jaw is an arch.
 * This bends the rows, with the gums, the palate and the tongue, once for the kit, so that all that is made from it goes by it: the front
 * teeth and the last ones stay where they are, and what is between them comes in round the curve.
 * Lengths are those of the kit's own face, in metres, x to the docent's left, y to the back.
 */
const { abs, hypot } = Math;

const BACK = -0.118; // y of the last teeth; from here back nothing changes
const HALF = 0.0337; // from there to the middle of the rows: to the side
const DEEP = 0.049; // and to the front
// |x / HALF| ^ n + |y / DEEP| ^ n = 1: an ellipse for 2, more of a box above that
const MODEL = 2.8;
const JAW = 2;
const BENT = ["teeth", "tongue"];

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
    kit.parts[name].position = own;
  }
  return kit;
}
