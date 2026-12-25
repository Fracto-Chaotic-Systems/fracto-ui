/** What the hair modules share. */
export const HAIR_POINTS = 10; // points of a guide curve

/** 0 below a, 1 above b, eased between them. */
export const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// -- short vectors, for what grows hair by hair
const { cos, sin, hypot } = Math;
export const add = (a, b, by = 1) => a.map((x, k) => x + b[k] * by);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const unit = (v) => {
  const l = hypot(...v) || 1e-9;
  return v.map((x) => x / l);
};
/** `v` turned about a unit axis. */
export const turned = (v, axis, angle) => {
  const c = cos(angle),
    s = sin(angle),
    w = cross(axis, v),
    d = dot(axis, v) * (1 - c);
  return v.map((x, k) => x * c + w[k] * s + axis[k] * d);
};
