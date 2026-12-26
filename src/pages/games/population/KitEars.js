/**
 * Earlobes. The model's lobe is drawn down to a point and is thin as paper there. Here its lower
 * part is given flesh, an oval all the way down, and a round end. Its length and its course
 * stay as the genes made them. The kit has finer faces there (`refit_skin.py --lobes`). Axes as
 * in the kit: x to the side, -y to the front, z up.
 */
import { neighbours } from "./KitLids.js";
import { add, cross, dot, smooth, unit } from "./KitMath.js";

const { atan2, cos, sin, sqrt, min, max, abs, hypot, exp } = Math;
const JOINTS = 4;
const FROM = [0.8, 3]; // along the chain of lobe joints: as it was, all new
const KNOTS = [1, 1.4, 1.8, 2.2, 2.6, 3, 3.4];
// of a docent of ordinary height, in metres
const BROAD = 0.0062; // half the lobe's breadth where the round end begins, at the least
const THICK = 0.0043; // half its thickness, at the least
const SOFT = 9; // passes
const END = 0.0075; // length of the round end

/** How far down the chain of lobe joints a vertex is, 0 to 4; per side, only lobes. */
const chains = new WeakMap();
function lobes_of(kit) {
  const { joints, weights, count } = kit.parts.body;
  if (!joints || !weights) return [];
  if (chains.has(joints)) return chains.get(joints);
  const out = ["l", "r"].map((side) => {
    const chain = new Map(
        Array.from({ length: JOINTS }, (_, i) => [
          kit.joint[`ear_lobe_0${i + 1}_${side}`],
          i + 1,
        ]),
      ),
      skin = [];
    if (chain.has(undefined)) return skin;
    for (let i = 0; i < count; i++) {
      let down = 0;
      for (let c = 0; c < 4; c++)
        down +=
          ((chain.get(joints[i * 4 + c]) ?? 0) * weights[i * 4 + c]) / 255;
      if (down > 0.5) skin.push([i, down]);
    }
    return skin;
  });
  chains.set(joints, out);
  return out;
}

/** Breadth runs from front to back, thickness from the head outward, both across `along`. */
function frame(along) {
  const broad = unit(add([0, 1, 0], along, -along[1]));
  return [broad, cross(along, broad)];
}

/** The middle line of a lobe with its half breadth and thickness at every knot. */
function course(at, skin) {
  let line = KNOTS.map((knot) => {
    let sum = [0, 0, 0],
      all = 0;
    for (const [i, down] of skin) {
      const w = exp(-(((down - knot) / 0.3) ** 2));
      sum = add(sum, at(i), w);
      all += w;
    }
    return { p: sum.map((x) => x / all) };
  });
  const along = (k) =>
    unit(add(line[min(k + 1, line.length - 1)].p, line[max(k - 1, 0)].p, -1));
  line = line.map(({ p }, k) => {
    const [broad, thick] = frame(along(k)),
      near = skin.filter(([, down]) => abs(down - KNOTS[k]) < 0.3),
      range = (axis) => {
        const list = near.map(([i]) => dot(add(at(i), p, -1), axis));
        return [min(...list), max(...list)];
      },
      b = range(broad),
      t = range(thick);
    return {
      p: add(add(p, broad, (b[0] + b[1]) / 2), thick, (t[0] + t[1]) / 2),
      broad: (b[1] - b[0]) / 2,
      thick: (t[1] - t[0]) / 2,
    };
  });
  // the tip: whatever lies farthest that way
  const last = line.at(-1),
    way = unit(add(last.p, line.at(-3).p, -1));
  let tip = null,
    far = -Infinity;
  for (const [i] of skin) {
    const d = dot(add(at(i), last.p, -1), way);
    if (d > far) {
      far = d;
      tip = at(i);
    }
  }
  return [...line, { p: tip, broad: 0, thick: 0 }];
}

/** Gives both lobes in `body` (changed in place) their flesh. `size`: 1 for ordinary height. */
export function round_lobes(kit, body, size = 1) {
  for (const skin of lobes_of(kit)) {
    if (skin.length < 40) continue;
    const at = (i) => Array.from(body.subarray(i * 3, i * 3 + 3)),
      line = course(at, skin),
      start = [0];
    for (let k = 1; k < line.length; k++)
      start.push(start[k - 1] + hypot(...add(line[k].p, line[k - 1].p, -1)));
    const whole = start.at(-1),
      end = min(END * size, whole * 0.4);
    // place on the line, its direction there, and what the lobe measures there
    const on_line = (s) => {
      let k = 0;
      while (k < line.length - 2 && start[k + 1] < s) k++;
      const t = (s - start[k]) / (start[k + 1] - start[k] || 1),
        mix = (key) => line[k][key] + (line[k + 1][key] - line[k][key]) * t;
      const way = (j) =>
        unit(
          add(line[min(j + 1, line.length - 1)].p, line[max(j - 1, 0)].p, -1),
        );
      return {
        p: add(line[k].p, add(line[k + 1].p, line[k].p, -1), t),
        along: unit(add(way(k), add(way(k + 1), way(k), -1), t)),
        broad: mix("broad"),
        thick: mix("thick"),
      };
    };
    const place = (v) => {
      let best = 0,
        far = Infinity;
      for (let k = 0; k < line.length - 1; k++) {
        const e = add(line[k + 1].p, line[k].p, -1),
          l = dot(e, e) || 1e-12,
          t = min(1, max(0, dot(add(v, line[k].p, -1), e) / l)),
          d = hypot(...add(v, add(line[k].p, e, t), -1));
        if (d < far) {
          far = d;
          best = start[k] + sqrt(l) * t;
        }
      }
      return best;
    };
    const next = skin.map(([i, down]) => {
      const v = at(i),
        much = smooth(...FROM, down);
      if (!much) return v;
      const s = place(v),
        here = on_line(s),
        [broad, thick] = frame(here.along),
        off = add(v, here.p, -1),
        b = dot(off, broad),
        t = dot(off, thick);
      const left = min(1, (whole - s) / end), // 1 before the round end, 0 at the tip
        round = sqrt(max(0, 1 - (1 - left) ** 2)),
        wide = max(here.broad, BROAD * size) * round,
        deep = max(here.thick, THICK * size) * round;
      // round the lobe the vertex keeps its direction
      const angle = atan2(
        t / max(here.thick, 0.0004 * size),
        b / max(here.broad, 0.0008 * size),
      );
      const to = add(
        add(here.p, broad, wide * cos(angle)),
        thick,
        deep * sin(angle),
      );
      return add(v, add(to, v, -1), much);
    });
    skin.forEach(([i], k) => body.set(next[k], i * 3));
    // where old and new meet, no step
    const near = neighbours(kit.parts.body);
    for (let pass = 0; pass < SOFT; pass++) {
      const was = skin.map(([i, down]) => {
        const much =
          0.6 * smooth(0.5, 1.2, down) * (1 - smooth(3.1, 3.6, down));
        if (!much) return null;
        const list = [...near[i]],
          mean = list.reduce(
            (sum, k) => add(sum, at(k), 1 / list.length),
            [0, 0, 0],
          );
        return add(at(i), add(mean, at(i), -1), much);
      });
      skin.forEach(([i], k) => was[k] && body.set(was[k], i * 3));
    }
  }
}
