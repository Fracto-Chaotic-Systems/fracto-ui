/**
 * Which figure is under a pointer: everybody is a few rounded rods here, those of their shadows (`StageShadows.js`), a little
 * thicker, for cloth and hair. Much cheaper than asking which triangle is hit. Pure numbers.
 */
const { hypot, max, min } = Math;
const THICKER = 0.045; // metres
const SPARE = { mouse: 3, touch: 12 }; // pixels

/**
 * How far from a point of the picture the nearest rod ends, in pixels: 0 or less is on it. `ends`: two for each rod, { x, y, deep } in pixels
 * and metres before the eye; `thick`: of each, in metres; `focal`: pixels of a metre at one metre's distance.
 */
export function off_figure({ x, y }, ends, thick, focal) {
  let least = Infinity;
  thick.forEach((wide, i) => {
    const [a, b] = [ends[i * 2], ends[i * 2 + 1]];
    if (a.deep < 0.05 || b.deep < 0.05) return;
    const [dx, dy] = [b.x - a.x, b.y - a.y],
      long = dx * dx + dy * dy || 1,
      t = min(1, max(0, ((x - a.x) * dx + (y - a.y) * dy) / long)),
      deep = a.deep + (b.deep - a.deep) * t;
    least = min(
      least,
      hypot(x - a.x - dx * t, y - a.y - dy * t) -
        ((wide + THICKER) * focal) / deep,
    );
  });
  return least;
}

/** The nearest of the figures that are hit: `figures` [{ id, far, ends, thick }]; null if there is none. */
export function figure_under(point, figures, focal) {
  const spare = SPARE[point.touch ? "touch" : "mouse"];
  let best = null;
  for (const one of figures)
    if (
      (!best || one.far < best.far) &&
      off_figure(point, one.ends, one.thick, focal) <= spare
    )
      best = one;
  return best?.id ?? null;
}
