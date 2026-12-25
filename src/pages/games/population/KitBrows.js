/**
 * Raised eyebrows. The model's own brow shapes stretch a brow upward and leave its lower edge
 * at the lid, which on a docent's large eyes reads as a frown. Here the whole brow rides up
 * along the forehead: `browInnerUp` its inner part, `browOuterUpLeft` and `...Right` the rest,
 * together all of it. Only skin that carries or surrounds a brow moves.
 */
const LIFT = 0.0145; // metres at full strength, on a docent of ordinary size
const COLUMNS = 7;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Lower and upper edge of one brow, column by column outward from the nose. */
function edges(points) {
  const across = points.map(([x]) => Math.abs(x)).sort((a, b) => a - b),
    at = (share) => across[Math.floor(share * (across.length - 1))],
    from = at(0.02),
    to = at(0.98);
  const columns = Array.from({ length: COLUMNS }, () => []);
  for (const [x, , z] of points) {
    const c = Math.floor(((Math.abs(x) - from) / (to - from)) * COLUMNS);
    columns[Math.min(COLUMNS - 1, Math.max(0, c))].push(z);
  }
  let last = null;
  const bands = columns.map((list) => {
    if (list.length < 3) return last;
    list.sort((a, b) => a - b);
    last = [
      list[Math.floor(list.length * 0.08)],
      list[Math.floor(list.length * 0.92)],
    ];
    return last;
  });
  const first = bands.find(Boolean);
  const band = (x) => {
    const c = Math.min(
        COLUMNS - 1,
        Math.max(0, ((x - from) / (to - from)) * COLUMNS - 0.5),
      ),
      i = Math.floor(c),
      a = bands[i] ?? first,
      b = bands[Math.min(COLUMNS - 1, i + 1)] ?? a;
    return a.map((z, k) => z + (b[k] - z) * (c - i));
  };
  return { from, to, band };
}

/**
 * `body`, `normal`: the finished skin; `roots`: skin vertices that carry a brow hair.
 * Gives { shape name: displacement of every skin vertex }.
 */
export function brow_shapes(body, normal, roots, size = 1) {
  const count = body.length / 3,
    out = Object.fromEntries(
      ["browInnerUp", "browOuterUpLeft", "browOuterUpRight"].map((name) => [
        name,
        new Float32Array(count * 3),
      ]),
    );
  const all = [...roots].map((i) =>
    Array.from(body.subarray(i * 3, i * 3 + 3)),
  );
  for (const [side, outer] of [
    [1, "browOuterUpLeft"],
    [-1, "browOuterUpRight"],
  ]) {
    const mine = all.filter(([x]) => x * side > 0);
    if (mine.length < 10) continue;
    const { from, to, band } = edges(mine),
      back = Math.max(...mine.map(([, y]) => y)) + 0.012 * size;
    for (let i = 0; i < count; i++) {
      const [x0, y, z] = body.subarray(i * 3, i * 3 + 3),
        x = x0 * side;
      if (x < -0.004 || x > to + 0.03 * size || y > back) continue;
      const [low, high] = band(x),
        tall = Math.max(0.006, high - low),
        by =
          smooth(low - 0.007 * size, low + 0.001 * size, z) *
          (1 - smooth(high, high + tall + 0.022 * size, z)) *
          smooth(from - 0.018 * size, from, x) *
          (1 - smooth(to, to + 0.02 * size, x));
      if (by <= 0) continue;
      // along the skin, so that the brow stays on the forehead
      const n = normal.subarray(i * 3, i * 3 + 3),
        way = [-n[2] * n[0], -n[2] * n[1], 1 - n[2] * n[2]],
        long = Math.hypot(...way) || 1,
        out_there = smooth(
          from + 0.25 * (to - from),
          from + 0.6 * (to - from),
          x,
        );
      for (let k = 0; k < 3; k++) {
        const move = (way[k] / long) * LIFT * size * by;
        out.browInnerUp[i * 3 + k] += move * (1 - out_there);
        out[outer][i * 3 + k] += move * out_there;
      }
    }
  }
  return out;
}
