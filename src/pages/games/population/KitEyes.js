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

const WHITE_UNDER = 0.13, // of half an iris, from the line of the lashes to the iris
  LID_OVER = 0.06, // of the pupil at most, by the upper lid
  SMALLEST = 0.86;

/**
 * How to set the irises of a docent between its lids, so that a little white shows under them:
 * turned up by `lifts`, and as much smaller, by `size`, as it takes for the upper lid to
 * leave the pupil free. `lids`: for each eye { lower, upper }, the heights of the lines of the
 * lashes at the middle of the iris, in halves of the iris; `pupil`: half of the pupil.
 */
export function set_irises(lids, pupil) {
  const size = Math.max(
    SMALLEST,
    Math.min(
      1,
      ...lids.map(
        ({ lower, upper }) =>
          (upper + LID_OVER - lower - WHITE_UNDER) / (1 + pupil),
      ),
    ),
  );
  return {
    size,
    lifts: lids.map(({ lower, upper }) =>
      Math.max(
        0,
        Math.min(size + lower + WHITE_UNDER, upper + LID_OVER - pupil * size),
      ),
    ),
  };
}

/**
 * Turns the eyes of a surface up about their middles, by `angles` (radians), each about the axis
 * from one side of its iris to the other (`frames` of `iris_places`).
 */
export function turn_eyes({ position, normal }, centres, frames, angles) {
  const turned = (v, { side }, angle) => {
    const [c, s] = [Math.cos(angle), Math.sin(angle)],
      d = v[0] * side[0] + v[1] * side[1] + v[2] * side[2],
      w = [
        side[1] * v[2] - side[2] * v[1],
        side[2] * v[0] - side[0] * v[2],
        side[0] * v[1] - side[1] * v[0],
      ];
    return v.map((x, k) => x * c + w[k] * s + side[k] * d * (1 - c));
  };
  for (let i = 0; i < position.length; i += 3) {
    const p = Array.from(position.subarray(i, i + 3)),
      far = centres.map((c) => Math.hypot(...p.map((x, k) => x - c[k]))),
      eye = far.indexOf(Math.min(...far));
    if (!angles[eye]) continue;
    // up is from ahead toward `up`: against the turn of the hand about `side` or with it
    const { ahead, up, side } = frames[eye],
      hand =
        (side[1] * ahead[2] - side[2] * ahead[1]) * up[0] +
        (side[2] * ahead[0] - side[0] * ahead[2]) * up[1] +
        (side[0] * ahead[1] - side[1] * ahead[0]) * up[2],
      angle = angles[eye] * Math.sign(hand);
    const v = turned(
      p.map((x, k) => x - centres[eye][k]),
      frames[eye],
      angle,
    );
    position.set(
      v.map((x, k) => x + centres[eye][k]),
      i,
    );
    normal.set(
      turned(Array.from(normal.subarray(i, i + 3)), frames[eye], angle),
      i,
    );
  }
}
