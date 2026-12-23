// Offline experiment. Keep v2 samples, smoothing, palette and category rules.
import FractoColors, {
  GREY_BASE,
  GREY_RANGE,
} from "@fracto/sdk/FractoColors.js";
import { window_layout } from "@fracto/sdk/terrain/Window.js";

const missing = -2147483648;
const category = (p) => (p === 0 ? 0 : p < 0 ? 1 : 2);
export function histogram({ patterns, iterations }) {
  const counts = [new Map(), new Map(), new Map()];
  for (let i = 0; i < patterns.length; i++) {
    if (patterns[i] === missing) continue;
    const bin = counts[category(patterns[i])],
      n = Math.abs(iterations[i]);
    bin.set(n, (bin.get(n) ?? 0) + 1);
  }
  return counts;
}

export function coordinates(code) {
  const {
    bounds: { left, right, top },
  } = window_layout(code);
  return [(left + 2) / (right - left), (2 - top) / (right - left)];
}

// Reflect each southern placement independently, including the second row.
export function palette(grid, half, x, y, width) {
  const bins = [{}, {}, {}],
    counts = [0, 0, 0];
  for (let row = y; row < y + width; row++)
    for (let col = x; col < x + width; col++) {
      const r = row >= half ? 2 * half - 1 - row : row;
      const tile = grid.get(col + "/" + r);
      if (!tile) continue;
      for (let c = 0; c < 3; c++)
        for (const [n, count] of tile[c]) {
          const k = "_" + n;
          counts[c] += count;
          bins[c][k] = (bins[c][k] ?? 0) + count;
        }
    }
  return bins.map((bin, c) =>
    FractoColors.get_greys_map(
      { length: counts[c] },
      bin,
      c ? 15 : GREY_BASE,
      c ? 40 : GREY_RANGE,
    ),
  );
}

export function level_palettes(tiles, level) {
  const grid = new Map(),
    corners = new Map(),
    half = 2 ** (level - 1);
  for (const [code, tile] of tiles) {
    if (code.length !== level) throw Error("Mixed tone levels");
    grid.set(coordinates(code).join("/"), histogram(tile));
  }
  function corner(x, y) {
    const key = x + "/" + y;
    if (!corners.has(key))
      corners.set(key, palette(grid, half, x - 2, y - 2, 4));
    return corners.get(key);
  }
  return (code) => {
    const [x, y] = coordinates(code);
    return {
      direct: palette(grid, half, x - 2, y - 2, 5),
      corners: [
        corner(x, y),
        corner(x + 1, y),
        corner(x, y + 1),
        corner(x + 1, y + 1),
      ],
    };
  };
}

// Every incident tile contributes to all four of its corner maps. This
// guarantees an entry for every sample, even at a hole or outer boundary.
export function map_tones({ patterns, iterations }, { direct, corners }) {
  const flat = new Uint8Array(65536),
    blended = new Uint8Array(65536);
  for (let i = 0; i < patterns.length; i++) {
    if (patterns[i] === missing) continue;
    const c = category(patterns[i]),
      k = "_" + Math.abs(iterations[i]);
    const x = i % 256,
      y = i >> 8;
    flat[i] = direct[c][k];
    const north = (255 - x) * corners[0][c][k] + x * corners[1][c][k];
    const south = (255 - x) * corners[2][c][k] + x * corners[3][c][k];
    blended[i] = Math.round(((255 - y) * north + y * south) / (255 * 255));
  }
  return { flat, blended };
}
