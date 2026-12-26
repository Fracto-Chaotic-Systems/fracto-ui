/**
 * Eyeballs. The model's iris is a flat disc behind a clear cornea that is not carried here,
 * so from the side an eye looked cut off. This lays the iris on the ball, with the slight
 * bulge of a cornea, and gives the shade that the lids throw on a ball. The builder does the
 * same (`skills/character-archetype/scripts/shape_fields.py`, `round_eyes`): keep them in step.
 */
const DEGREE = Math.PI / 180;
const IRIS = [24 * DEGREE, 31 * DEGREE]; // from the line of sight: all iris, no more iris
const WHITE = [33 * DEGREE, 60 * DEGREE]; // where the ball's own size is read
const BULGE = 0.055; // of the ball's radius, in the middle of the iris

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Changes `position` in place. `centres`: where each eye turns, [x, y, z]; the line of sight
 * is -y. Returns the shade of every vertex, 0 to 1. `lids`: their shade is worked out where the
 * lids are (`KitLidShade.js`), so none is laid on the ball here.
 */
export function round_eyes(position, centres, lids = false) {
  const count = position.length / 3,
    shade = new Float32Array(count).fill(1),
    ball = centres.map(() => []),
    of = [];
  for (let i = 0; i < count; i++) {
    const [x, y, z] = position.subarray(i * 3, i * 3 + 3);
    let best = null;
    centres.forEach((c, eye) => {
      const v = [x - c[0], y - c[1], z - c[2]],
        far = Math.hypot(...v);
      if (!best || far < best.far)
        best = { eye, v, far, angle: Math.acos(-v[1] / (far || 1)) };
    });
    of.push(best);
    if (best.angle > WHITE[0] && best.angle < WHITE[1])
      ball[best.eye].push(best.far);
  }
  const radius = ball.map(
    (list) => list.sort((a, b) => a - b)[Math.floor(list.length * 0.6)],
  );
  of.forEach(({ eye, v, far, angle }, i) => {
    const inside = 1 - smooth(...IRIS, angle),
      dome = Math.max(0, 1 - (angle / IRIS[1]) ** 2),
      to = radius[eye] * (1 + BULGE * dome),
      by = (far + (to - far) * inside) / (far || 1);
    v.forEach((x, k) => (position[i * 3 + k] = centres[eye][k] + x * by));
    // darker toward the rim, and a little under the upper lid
    shade[i] =
      (1 - 0.5 * smooth(28 * DEGREE, 72 * DEGREE, angle)) *
      (lids ? 1 : 1 - 0.3 * smooth(0.2, 0.75, v[2] / (far || 1)));
  });
  return shade;
}
