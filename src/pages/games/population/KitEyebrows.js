/**
 * Eyebrows, hair by hair. The kit names a line on the skin along each brow (`brow_lines`); how
 * dense, wide, long, arched, tilted and unruly a brow is are genes (`brow.*`).
 *
 * The hairs stand where a small patch says (`PATCH`), laid side by side along the brow like
 * turf. Its places are spread evenly, and ranked: any first few of them are spread evenly too.
 * So a thin brow, or the thin edge of a full one, leaves out the last ranks and is never bunchy.
 * Every hair lies on the skin, moves with the skin under it, and stands up in alarm.
 *
 * One brow, on the side of the swatch on the scalp, carries a streak in the swatch's colour: a
 * narrow line of hairs of its own, combed up and away from the nose.
 */
import { colour_of } from "./KitGenes.js";
import { dense_change } from "./KitFile.js";
import { grown, random_of } from "./KitHair.js";
import { HAIR_POINTS, add, cross, dot, smooth, unit } from "./KitMath.js";

const { abs, atan2, ceil, floor, hypot, max, min, sin, cos, sqrt, PI } = Math;
const FULL = 80, // hairs per square centimetre with every rank of the patch
  RANKS = 96,
  SIDE = sqrt(RANKS / FULL) / 100, // metres
  SEGS = 3,
  PER = SEGS * 2 + 1,
  REACH = 0.011; // metres round a hair in which its skin is looked for

/** [x, y] in 0..1, best first: each new place is the one farthest from all before it. */
export function make_patch(ranks = RANKS) {
  const random = random_of("a patch of brow"),
    out = [];
  while (out.length < ranks) {
    let best = null;
    for (let i = 0; i < 24 + out.length * 2; i++) {
      const p = [random.next(), random.next()];
      let near = 9;
      for (const q of out) {
        // over the edge the patch begins again
        const dx = abs(p[0] - q[0]),
          dy = abs(p[1] - q[1]);
        near = min(near, hypot(min(dx, 1 - dx), min(dy, 1 - dy)));
      }
      if (!best || near > best.near) best = { near, p };
    }
    out.push(best.p);
  }
  return out;
}
let patch = null;

/** Nearest place on a triangle, as shares of its corners. */
function on_triangle(p, a, b, c) {
  const ab = add(b, a, -1),
    ac = add(c, a, -1),
    ap = add(p, a, -1);
  const d1 = dot(ab, ap),
    d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const bp = add(p, b, -1),
    d3 = dot(ab, bp),
    d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return [1 - v, v, 0];
  }
  const cp = add(p, c, -1),
    d5 = dot(ab, cp),
    d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return [1 - w, 0, w];
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return [0, 1 - w, w];
  }
  const all = va + vb + vc;
  return [va / all, vb / all, vc / all];
}

/** The skin round a line, to lay hairs on. */
function skin_near(kit, shape, line) {
  const { index, source } = kit.parts.body,
    { body } = shape.parts,
    normal = shape.body_normal;
  const at = (list, v) => [list[v * 3], list[v * 3 + 1], list[v * 3 + 2]];
  // only what is close to the line, first by its box and then by distance
  const low = [0, 1, 2].map((c) => min(...line.map((q) => q[c])) - 0.03),
    high = [0, 1, 2].map((c) => max(...line.map((q) => q[c])) + 0.03);
  const triangles = [];
  for (let i = 0; i < index.length; i += 3) {
    const first = source[index[i]] * 3;
    if (
      body[first] < low[0] ||
      body[first] > high[0] ||
      body[first + 1] < low[1] ||
      body[first + 1] > high[1] ||
      body[first + 2] < low[2] ||
      body[first + 2] > high[2]
    )
      continue;
    const v = [source[index[i]], source[index[i + 1]], source[index[i + 2]]],
      corners = v.map((k) => at(body, k));
    if (!line.some((q) => hypot(...add(corners[0], q, -1)) < 0.03)) continue;
    triangles.push({
      v,
      corners,
      middle: corners.reduce((a, b) => add(a, b, 1 / 3), [0, 0, 0]),
    });
  }
  // the triangles round a place, for every small cube of space once
  const cubes = new Map();
  const round = (p) => {
    const cube = p.map((x) => floor(x / 0.004)),
      key = cube.join();
    if (!cubes.has(key)) {
      const centre = cube.map((x) => (x + 0.5) * 0.004);
      cubes.set(
        key,
        triangles.filter((t) => hypot(...add(t.middle, centre, -1)) < REACH),
      );
    }
    return cubes.get(key);
  };
  /** { p: place on the skin, n: way out of it, v, w: the vertices that carry it } */
  const nearest = (p, among = triangles) => {
    let best = null;
    for (const { v, corners } of among) {
      const w = on_triangle(p, ...corners),
        q = [0, 1, 2].map(
          (c) =>
            corners[0][c] * w[0] + corners[1][c] * w[1] + corners[2][c] * w[2],
        ),
        far = hypot(...add(q, p, -1));
      if (!best || far < best.far) best = { far, p: q, v, w };
    }
    if (!best) return null;
    best.n = unit(
      best.v.reduce(
        (sum, k, c) => add(sum, at(normal, k), best.w[c]),
        [0, 0, 0],
      ),
    );
    return best;
  };
  return { round, nearest };
}

/** One brow's own line and outline, in metres along and across it. */
function outline(kit, genome, shape, side, size) {
  const { body } = shape.parts;
  const line = kit.brow_lines[side].map(({ at, by }) =>
    at.reduce(
      (sum, v, i) =>
        add(
          sum,
          [0, 1, 2].map((c) => body[v * 3 + c]),
          by[i],
        ),
      [0, 0, 0],
    ),
  );
  const skin = skin_near(kit, shape, line);
  const far = [0];
  for (let i = 1; i < line.length; i++)
    far.push(far[i - 1] + hypot(...add(line[i], line[i - 1], -1)));
  const whole = far.at(-1),
    long = whole * genome["brow.reach"],
    half = (genome["brow.width"] / 2000) * size,
    arch = (genome["brow.arch"] / 1000) * size,
    tilt = (genome["brow.tilt"] / 1000) * size,
    taper = genome["brow.taper"];
  /** Place and frame at `a` metres along the line, `b` across it (up is positive). */
  const frame = (a) => {
    let i = 1;
    while (i < far.length - 1 && far[i] < a) i++;
    const t = (a - far[i - 1]) / (far[i] - far[i - 1]),
      p = add(line[i - 1], add(line[i], line[i - 1], -1), t),
      before = line[max(0, i - 2)],
      after = line[min(line.length - 1, i + 1)],
      along = unit(add(after, before, -1));
    return { p, along };
  };
  const bend = (a) => {
    const u = a / long;
    return (
      arch * (smooth(0, 0.62, u) - 1.25 * smooth(0.62, 1.12, u)) +
      tilt * (u - 0.35)
    );
  };
  /** 1 inside the brow, falling to 0 over its soft edge. */
  const fill = (a, b) => {
    const u = a / long;
    if (u < -0.03 || u > 1.03) return 0;
    const h =
      half *
      (0.72 + 0.28 * smooth(0, 0.22, u)) *
      (1 - taper * smooth(0.4, 1, u));
    return (
      (1 - smooth(0.45, 1.1, abs(b - bend(a)) / h)) *
      smooth(-0.03, 0.13, u) *
      (1 - 0.75 * smooth(0.82, 1.03, u))
    );
  };
  const top = half * 1.1 + abs(arch) + abs(tilt);
  return { line, skin, long, half, frame, bend, fill, top };
}

/**
 * On which side of the head the swatch lies: "l", "r", or null without one. In the middle of
 * the forehead it counts where the ribbon falls. `hair`: what `grow_hair` gave.
 */
export function swatch_side(kit, genome, hair) {
  const place = kit.hair?.swatches?.placements[genome["hair.swatch"]];
  if (!place || !hair?.swatch) return null;
  let across = sin((place.turn * PI) / 180);
  if (abs(across) < 0.1) {
    across = 0;
    const from = hair.swatch.first * HAIR_POINTS * 3;
    for (let i = 0; i < HAIR_POINTS; i++)
      across += hair.rest.points[from + i * 3];
  }
  return across >= 0 ? "l" : "r";
}

/** One hair, laid on the skin from `root` on: its points at rest and in alarm. */
function lay(skin, root, first_way, along, random, options) {
  const { length, lift, layer, bend, out } = options,
    points = [add(root.p, root.n, -0.0003)],
    holds = [root];
  let at = root.p,
    way = first_way;
  for (let j = 1; j <= SEGS; j++) {
    const next = add(at, way, length / SEGS),
      hold = skin.nearest(next, skin.round(next)) ?? holds[j - 1],
      s = j / SEGS;
    way = unit(add(add(hold.p, at, -1), along, bend * (length / SEGS)));
    at = hold.p;
    holds.push(hold);
    points.push(
      add(at, hold.n, layer * s ** 0.5 + lift * length * s ** 1.6 * 0.6),
    );
  }
  // in alarm the same hair stands, each its own way
  const wild = unit(
      add(unit(add(points[1], points[0], -1)), [
        random.normal(0, 0.45) + 0.2 * out,
        0,
        random.normal(0.25, 0.4),
      ]),
    ),
    rise = random.uniform(0.6, 1.1),
    stood = points.map((_, j) =>
      add(
        add(points[0], wild, (length * cos(rise) * j) / SEGS),
        root.n,
        (length * sin(rise) * j) / SEGS,
      ),
    );
  return { points, holds, stood };
}

/** The streak: where it begins, which way it goes and how long and wide it is. */
function streak_of(brow, genome, size) {
  const a = genome["brow.swatch_at"] * brow.long,
    { along } = brow.frame(a),
    // the gene counts from the level, the way of the hairs from the line of the brow
    level = (genome["brow.swatch_angle"] * PI) / 180,
    angle = level - atan2(along[2], hypot(along[0], along[1])),
    wide = (genome["brow.swatch_width"] / 1000) * size;
  // from the lower edge of the brow to well above it, to be seen from afar
  const low = brow.bend(a) - brow.half * 0.85,
    long = min(
      0.033 * size,
      max(0.0225 * size, (brow.half * 1.7) / sin(angle) + 0.008 * size),
    );
  return { a, low, long, wide, way: [cos(angle), sin(angle)] };
}

/**
 * Every hair of both brows: points at rest and in alarm, the skin that carries each.
 * `side`: which brow has the streak ("l", "r" or null).
 */
export function grow_eyebrows(kit, genome, shape, id, side_of_streak = null) {
  if (!kit.brow_lines || genome["brow.density"] === undefined) return null;
  patch ??= make_patch();
  const random = random_of(`${id} brows`),
    size = genome[kit.height.gene] / 1.3,
    part = genome["brow.density"] / FULL,
    long = genome["brow.length"] * size * (0.7 + 0.6 * grown(genome)),
    thick = (genome["brow.thick"] / 1000) * size,
    stray = (genome["brow.stray"] * PI) / 180,
    hairs = [],
    streak = [],
    shade = new Float32Array(kit.parts.body.count);
  for (const side of ["l", "r"]) {
    const brow = outline(kit, genome, shape, side, size),
      { skin } = brow,
      out = side === "l" ? 1 : -1,
      shift = [random.next(), random.next()];
    /** The skin at a place of the brow, with the ways along and up it. */
    const spot = (a, b) => {
      const { p, along } = brow.frame(a),
        first = skin.nearest(p, skin.round(p));
      if (!first) return null;
      const across = unit(cross(along, first.n)),
        up = across[2] < 0 ? across.map((c) => -c) : across,
        near = add(p, up, b),
        root = skin.nearest(near, skin.round(near));
      return root && { root, along, up };
    };
    const line =
      side === side_of_streak && genome["brow.swatch_at"] !== undefined
        ? streak_of(brow, genome, size)
        : null;
    /** Whether the streak has this place for itself. */
    const taken = (a, b) => {
      if (!line) return false;
      const x = a - line.a,
        y = b - line.low,
        on = x * line.way[0] + y * line.way[1];
      return (
        on > -0.001 &&
        on < line.long &&
        abs(y * line.way[0] - x * line.way[1]) < line.wide * 0.6
      );
    };
    const columns = ceil((brow.long * 1.06) / SIDE) + 1,
      rows = ceil(brow.top / SIDE) + 1;
    for (let x = -1; x < columns; x++)
      for (let y = -rows; y < rows; y++)
        for (let rank = 0; rank < part * RANKS; rank++) {
          const a = (x + patch[rank][0] + shift[0] - 0.5) * SIDE,
            b = (y + patch[rank][1] + shift[1] - 0.5) * SIDE;
          if (rank >= part * RANKS * brow.fill(a, b) || taken(a, b)) continue;
          const here = spot(a, b);
          if (!here) continue;
          const u = a / brow.long,
            v = (b - brow.bend(a)) / brow.half;
          // upright at the nose, then lying outward; from both edges toward the middle
          const lean =
            1.05 * (1 - smooth(0, 0.3, u)) +
            0.22 * (1 - smooth(0.3, 0.75, u)) -
            0.2 * smooth(0.7, 1, u) -
            0.38 * max(-1, min(1, v)) * smooth(0.05, 0.35, u) +
            random.normal(0, stray);
          const way = unit(
            add(
              here.along.map((c) => c * cos(lean)),
              here.up,
              sin(lean),
            ),
          );
          hairs.push({
            ...lay(skin, here.root, way, here.along, random, {
              length:
                long *
                (0.72 + 0.4 * sin(PI * min(1, max(0, u)) ** 0.8)) *
                random.uniform(0.7, 1.15),
              lift: genome["brow.lift"] * random.uniform(0.6, 1.4),
              layer: random.uniform(0.0003, 0.0009),
              bend: 0.12,
              out,
            }),
            width: thick * random.uniform(0.8, 1.2),
            tone: random.uniform(0.75, 1.12),
          });
        }
    if (line) {
      const middle = spot(line.a, line.low + line.long * 0.4),
        way = unit(
          add(
            middle.along.map((c) => c * line.way[0]),
            middle.up,
            line.way[1],
          ),
        );
      // close together, one row behind the other, so that it reads as a line
      const hair = min(0.009 * size, line.long * 0.5),
        steps = ceil((line.long - hair) / (0.0011 * size)),
        across = max(3, Math.round(line.wide / (0.0006 * size)));
      for (let i = 0; i <= steps; i++)
        for (let k = 0; k < across; k++) {
          const on =
              ((i + random.uniform(-0.4, 0.4)) / steps) * (line.long - hair),
            off =
              ((k + 0.5 + random.uniform(-0.3, 0.3)) / across - 0.5) *
              line.wide,
            here = spot(
              line.a + on * line.way[0] - off * line.way[1],
              line.low + on * line.way[1] + off * line.way[0],
            );
          if (!here) continue;
          streak.push({
            ...lay(skin, here.root, way, way, random, {
              length: hair * random.uniform(0.9, 1.1),
              lift: 0.08,
              layer: random.uniform(0.0016, 0.0022), // over the hairs beside it
              bend: 0.5,
              out,
            }),
            width: 0.0006 * size,
            tone: random.uniform(0.85, 1.05),
          });
        }
    }
    // the skin under a full brow is a little darker with it
    const { body } = shape.parts;
    for (let i = 0; i < shade.length; i++) {
      const p = [body[i * 3], body[i * 3 + 1], body[i * 3 + 2]];
      if (hypot(...add(p, brow.line[4], -1)) > 0.09) continue;
      let best = 9,
        a = 0,
        b = 0;
      for (let k = 0; k <= 24; k++) {
        const here = (k / 24) * brow.long,
          { p: q } = brow.frame(here),
          far = hypot(...add(p, q, -1));
        if (far < best) {
          best = far;
          a = here;
          b = p[2] < q[2] ? -far : far;
        }
      }
      shade[i] = max(shade[i], 0.5 * sqrt(part) * brow.fill(a, b));
    }
  }
  return { hairs, streak, shade };
}

/**
 * The brows as lists for a mesh, as in KitLashes.js, with `shade` for the skin and the same
 * lists for the `streak`, if there is one: `swatch` is its { side, colour }.
 */
export function eyebrow_surface(kit, genome, shape, id, faces, swatch) {
  const all = grow_eyebrows(kit, genome, shape, id, swatch?.side);
  if (!all) return null;
  const own = colour_of({ hsv: ["hair.h", "hair.s", "hair.v"] }, genome, 0);
  return {
    ...lists_of(kit, shape, all.hairs, own, faces),
    shade: all.shade,
    streak: all.streak.length
      ? lists_of(kit, shape, all.streak, swatch.colour, faces)
      : null,
  };
}

function lists_of(kit, shape, hairs, hair, faces) {
  const n = hairs.length * PER,
    part = kit.parts.body,
    out = {
      count: n,
      position: new Float32Array(n * 3),
      normal: new Float32Array(n * 3),
      color: new Float32Array(n * 3),
      uv: new Float32Array(n * 2),
      joints: new Uint8Array(n * 4),
      weights: new Uint8Array(n * 4),
      index: [],
      moves: {},
    };
  const alarm = new Float32Array(n * 3),
    carried = [];
  hairs.forEach(({ points, holds, stood, width, tone }, i) => {
    const first = i * PER;
    for (let j = 0; j <= SEGS; j++) {
      const { n: normal, v, w } = holds[j],
        way = unit(add(points[min(SEGS, j + 1)], points[min(SEGS - 1, j)], -1)),
        side = unit(cross(way, normal)),
        r = 0.5 * width * (1 - (j / SEGS) ** 1.7),
        skin = holds[0].v[holds[0].w.indexOf(max(...holds[0].w))];
      for (const k of j < SEGS ? [-1, 1] : [0]) {
        const at = first + j * 2 + (k > 0 ? 1 : 0);
        const p = add(points[j], side, r * k);
        out.position.set(p, at * 3);
        out.normal.set(normal, at * 3);
        out.color.set(
          hair.map((x) => min(1, x * tone * (0.8 + (0.3 * j) / SEGS))),
          at * 3,
        );
        out.joints.set(part.joints.subarray(skin * 4, skin * 4 + 4), at * 4);
        out.weights.set(part.weights.subarray(skin * 4, skin * 4 + 4), at * 4);
        alarm.set(add(stood[j], points[j], -1), at * 3);
        carried.push({ at, v, w });
      }
      if (j < SEGS - 1) {
        const a = first + j * 2;
        out.index.push(a, a + 1, a + 3, a, a + 3, a + 2);
      } else if (j === SEGS - 1)
        out.index.push(first + j * 2, first + j * 2 + 1, first + PER - 1);
    }
  });
  if (!faces) return out;
  const wanted = (name) => faces === true || faces.includes(name);
  if (wanted("hairAlert")) out.moves.hairAlert = alarm;
  for (const [name, change] of Object.entries(part.morphs)) {
    if (!wanted(name)) continue;
    const lift = shape.brows?.[name],
      dense = lift ?? dense_change(change, part.count),
      by = (v) => (lift ? 1 : shape.gain[v] * shape.scale);
    let list = null;
    for (const { at, v, w } of carried) {
      const strong = v.map((k, i) => by(k) * w[i]);
      for (let c = 0; c < 3; c++) {
        const x =
          dense[v[0] * 3 + c] * strong[0] +
          dense[v[1] * 3 + c] * strong[1] +
          dense[v[2] * 3 + c] * strong[2];
        if (abs(x) < 1e-6) continue;
        list ??= new Float32Array(n * 3);
        list[at * 3 + c] = x;
      }
    }
    if (list) out.moves[name] = list;
  }
  return out;
}
