/** What the hair modules share. */
export const HAIR_POINTS = 10; // points of a guide curve

/** 0 below a, 1 above b, eased between them. */
export const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
