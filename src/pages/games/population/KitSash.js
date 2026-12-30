/**
 * The sash. Genes add up, so the kit's sash and tunic each come out a little too wide or too narrow
 * for one docent or another. Here the sash is drawn tight on each: it lies on the cloth all
 * round, takes the tunic in under it, and the cloth gathers in small folds above and below. The skirt
 * is one piece from there to its hem: one line over the hips, and on it folds that start at the sash.
 * Axes as in the kit: x to the side, -y to the front, z up. Lengths in metres.
 */
import {
  LONGEST,
  chance_of,
  drape,
  gather,
  hang,
  heaped,
  rise,
} from "./KitFolds.js";
import { neighbours } from "./KitLids.js";
import { smooth } from "./KitMath.js";

const { atan2, cos, sin, hypot, exp, floor, min, max, abs, round, PI } = Math;
const TURN = 2 * PI;
const BINS = 72; // round the waist
const TAKEN_IN = 0.008; // by which the sash makes the waist narrower
const THICK = 0.0048; // how far the middle of the sash stands off the cloth under it
const UNDER = 0.004; // cloth hidden by the sash lies this much deeper, so that it never comes through
const LAYER = 0.0035; // from the outside of cloth to its lining
const LINING = 0.0045; // the same for the skirt, that is thicker
const TRIM = 0.0027; // how far the hem's trim stands out
const LINED = 0.86; // the lining goes so far along with the folds of the skirt, or it would come through their steep sides
const NARROWER = 0.9; // a pulled sash is less wide
// how far above the sash the cloth is drawn in, before the middle and at the side: at the sides the lowest ribs are just above it
const REACH = [0.04, 0.014];
const HIPS = 0.35; // so far down the skirt the hips are widest, of the way from the sash to the hem
const ROUND = 0.55; // how much of the hips' fullness the skirt shows
const HELD = 0.15; // the skirt goes from moving with the sash to moving with the legs over this length: in a shorter one a thigh pushes it up over its own gathers
const FINE = 0.0065; // longer edges near the sash are split, or the folds would have corners

// -- a number for every direction round the waist, 0 at the front
const bin_of = (a) => ((((a / TURN) * BINS) % BINS) + BINS) % BINS;
function round_the_waist(list, a) {
  const at = bin_of(a),
    i = floor(at) % BINS,
    t = at - floor(at);
  return list[i] + (list[(i + 1) % BINS] - list[i]) * t;
}
/** Means per direction of [angle, value] pairs, gaps filled, then evened. */
function ring(pairs, passes, pick) {
  const sum = new Float64Array(BINS),
    all = new Float64Array(BINS);
  for (const [a, value] of pairs) {
    const i = round(bin_of(a)) % BINS;
    if (pick) sum[i] = all[i] ? pick(sum[i], value) : value;
    else sum[i] += value;
    all[i]++;
  }
  let out = Array.from(sum, (x, i) =>
    all[i] ? (pick ? x : x / all[i]) : null,
  );
  if (out.every((x) => x === null)) return null;
  for (let i = 0; i < BINS; i++) {
    if (all[i]) continue;
    let l = 1,
      r = 1;
    while (!all[(i - l + BINS) % BINS]) l++;
    while (!all[(i + r) % BINS]) r++;
    const a = out[(i - l + BINS) % BINS];
    out[i] = a + ((out[(i + r) % BINS] - a) * l) / (l + r);
    all[i] = 0;
  }
  for (let pass = 0; pass < passes; pass++)
    out = out.map(
      (x, i) => (out[(i + BINS - 1) % BINS] + 2 * x + out[(i + 1) % BINS]) / 4,
    );
  return out;
}

/** The pieces a mesh falls into, the largest first, as lists of its shared vertices. */
export function pieces({ count, source, index }) {
  const of = Array.from({ length: count }, (_, i) => i),
    top = (i) => {
      while (of[i] !== i) i = of[i] = of[of[i]];
      return i;
    };
  for (let i = 0; i < index.length; i += 3)
    for (const j of [1, 2])
      of[top(source[index[i]])] = top(source[index[i + j]]);
  const out = new Map();
  for (const i of new Set(source))
    out.set(top(i), [...(out.get(top(i)) ?? []), i]);
  return [...out.values()].sort((a, b) => b.length - a.length);
}

/** Splits the long edges `pick` accepts; all that belongs to a vertex goes along. */
export function split_edges(kit, name, pick) {
  const part = kit.parts[name],
    { position, source, index, uv } = part,
    mids = new Map(), // of shared vertices: "a b" → new shared vertex
    ends = [],
    twins = new Map(), // the same of the vertices with their own place in the picture
    source2 = Array.from(source),
    uv2 = uv && Array.from(uv),
    faces = [];
  const middle = (i, j) => {
    const [a, b] = [source[i], source[j]].sort((x, y) => x - y),
      key = a * 65536 + b;
    if (!mids.has(key)) {
      const p = [0, 1, 2].map((c) => [
        position[a * 3 + c],
        position[b * 3 + c],
      ]);
      mids.set(key, pick(p) ? part.count + ends.push([a, b]) - 1 : null);
    }
    const shared = mids.get(key);
    if (shared === null) return null;
    const own = min(i, j) * 65536 + max(i, j);
    if (!twins.has(own)) {
      twins.set(own, source2.push(shared) - 1);
      uv2?.push(
        (uv[i * 2] + uv[j * 2]) / 2,
        (uv[i * 2 + 1] + uv[j * 2 + 1]) / 2,
      );
    }
    return twins.get(own);
  };
  for (let f = 0; f < index.length; f += 3) {
    let t = [index[f], index[f + 1], index[f + 2]],
      m = t.map((i, k) => middle(i, t[(k + 1) % 3]));
    const cuts = m.filter((x) => x !== null).length;
    // turned so that the uncut edge, or the only cut one, comes first
    for (let k = 0; k < 2; k++)
      if ((cuts === 1 && m[0] === null) || (cuts === 2 && m[0] !== null)) {
        t = [t[1], t[2], t[0]];
        m = [m[1], m[2], m[0]];
      }
    const [a, b, c] = t,
      [ab, bc, ca] = m;
    if (!cuts) faces.push(a, b, c);
    else if (cuts === 1) faces.push(a, ab, c, ab, b, c);
    else if (cuts === 2) faces.push(c, ca, bc, ca, a, bc, a, b, bc);
    else faces.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  if (!ends.length) return;
  const was = part.count,
    longer = (list, size, Type = list.constructor) => {
      const out = new Type((was + ends.length) * size);
      out.set(list);
      ends.forEach(([a, b], n) => {
        for (let c = 0; c < size; c++) {
          const x = (list[a * size + c] + list[b * size + c]) / 2;
          out[(was + n) * size + c] = Type === Float32Array ? x : round(x);
        }
      });
      return out;
    };
  part.position = longer(position, 3);
  part.masks = Object.fromEntries(
    Object.entries(part.masks ?? {}).map(([key, mask]) => [
      key,
      longer(mask, mask.length / was),
    ]),
  );
  const joints = new Uint8Array((was + ends.length) * 4),
    weights = new Uint8Array(joints.length);
  joints.set(part.joints);
  weights.set(part.weights);
  ends.forEach(([a, b], n) => {
    const all = new Map();
    for (const v of [a, b]) weigh(all, part, v, 0.5);
    put_weights({ joints, weights }, was + n, all);
  });
  Object.assign(part, {
    joints,
    weights,
    count: was + ends.length,
    source: Uint32Array.from(source2),
    index: Uint32Array.from(faces),
    ...(uv ? { uv: Float32Array.from(uv2) } : {}),
  });
  for (const samples of Object.values(kit.changes))
    for (const sample of samples) {
      const change = sample.parts[name];
      if (!change) continue;
      if (!change.i) {
        change.d = longer(change.d, 3, Float32Array);
        continue;
      }
      const at = new Map(Array.from(change.i, (v, n) => [v, n])),
        i = Array.from(change.i),
        d = Array.from(change.d);
      ends.forEach(([a, b], n) => {
        const [p, q] = [at.get(a), at.get(b)];
        if (p === undefined && q === undefined) return;
        i.push(was + n);
        for (let c = 0; c < 3; c++)
          d.push(
            ((p === undefined ? 0 : change.d[p * 3 + c]) +
              (q === undefined ? 0 : change.d[q * 3 + c])) /
              2,
          );
      });
      change.i = Uint32Array.from(i);
      change.d = Float32Array.from(d);
    }
}

function weigh(all, { joints, weights }, v, by) {
  for (let c = 0; c < 4; c++)
    if (weights[v * 4 + c])
      all.set(
        joints[v * 4 + c],
        (all.get(joints[v * 4 + c]) ?? 0) + (weights[v * 4 + c] / 255) * by,
      );
}
function put_weights({ joints, weights }, v, all) {
  const four = [...all].sort((a, b) => b[1] - a[1]).slice(0, 4),
    sum = four.reduce((s, [, w]) => s + w, 0) || 1;
  let left = 255;
  for (let c = 3; c >= 0; c--) {
    const w = c ? round(((four[c]?.[1] ?? 0) / sum) * 255) : left;
    joints[v * 4 + c] = four[c]?.[0] ?? 0;
    weights[v * 4 + c] = w;
    left -= w;
  }
}

/** Which vertices look outward, on the reference: cloth has an outside and a lining. */
function outward({ count, position, source, index }, cy) {
  const n = new Float64Array(count * 2),
    at = (i, c) => position[i * 3 + c];
  for (let f = 0; f < index.length; f += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => source[index[f + k]]),
      u = [0, 1, 2].map((k) => at(b, k) - at(a, k)),
      v = [0, 1, 2].map((k) => at(c, k) - at(a, k)),
      x = u[1] * v[2] - u[2] * v[1],
      y = u[2] * v[0] - u[0] * v[2];
    for (const i of [a, b, c]) {
      n[i * 2] += x;
      n[i * 2 + 1] += y;
    }
  }
  return Uint8Array.from({ length: count }, (_, i) =>
    n[i * 2] * at(i, 0) + n[i * 2 + 1] * (at(i, 1) - cy) > 0 ? 1 : 0,
  );
}

/** Where the sash is and what it is tied over, for one shape. */
function measure(plan, parts) {
  const { sash, bodice, skirt } = parts;
  let front = Infinity,
    behind = -Infinity;
  for (const i of plan.loop) {
    front = min(front, sash[i * 3 + 1]);
    behind = max(behind, sash[i * 3 + 1]);
  }
  const cy = (front + behind) / 2,
    polar = (list, i) => [
      atan2(list[i * 3], cy - list[i * 3 + 1]),
      hypot(list[i * 3], list[i * 3 + 1] - cy),
      list[i * 3 + 2],
    ],
    loop = plan.loop.filter((i) => plan.out.sash[i]).map((i) => polar(sash, i)),
    low = ring(
      loop.map(([a, , z]) => [a, z]),
      14,
      min,
    ),
    high = ring(
      loop.map(([a, , z]) => [a, z]),
      14,
      max,
    ),
    middle = low.map((z, i) => (z + high[i]) / 2),
    wide = low.reduce((sum, z, i) => sum + (high[i] - z) / BINS, 0),
    half = low.map(() => (wide / 2) * NARROWER);
  const cloth = (list, name, from, to) =>
    ring(
      plan.near[name]
        .filter((i) => plan.out[name][i])
        .map((i) => polar(list, i))
        .filter(([a, , z]) => {
          const e = z - round_the_waist(middle, a);
          return e > from && e < to;
        })
        .map(([a, r]) => [a, r]),
      3,
    );
  const h = half.reduce((s, x) => s + x, 0) / BINS;
  return {
    cy,
    polar,
    middle,
    half,
    was: ring(
      loop.map(([a, r]) => [a, r]),
      2,
    ),
    waist: cloth(bodice, "bodice", -h, h * 1.3),
    edge: {
      bodice: cloth(bodice, "bodice", h - 0.004, h + 0.012),
      skirt: cloth(skirt, "skirt", -h - 0.012, -h + 0.004),
    },
  };
}

const plans = new WeakMap();

/** Once per kit: finer cloth at the waist, and cloth that moves as the sash on it does. */
export function prepare_sash(kit) {
  const { sash, bodice, skirt } = kit.parts;
  if (!sash?.weights || !bodice?.weights || !skirt?.weights) return kit;
  const [loop, ...rest] = pieces(sash),
    mean = (list, c) =>
      list.reduce((s, i) => s + sash.position[i * 3 + c], 0) / list.length,
    z = mean(loop, 2);
  rest.sort((a, b) => mean(b, 2) - mean(a, 2));
  const [knot = [], ...tails] = rest;
  split_edges(kit, "bodice", ([x, y, up]) => {
    const h = (up[0] + up[1]) / 2 - z;
    return (
      h > -0.05 &&
      h < 0.12 &&
      max(abs(x[0]), abs(x[1])) < 0.2 &&
      hypot(x[0] - x[1], y[0] - y[1], up[0] - up[1]) > FINE
    );
  });
  const plan = { loop, knot, tails: tails.flat(), out: {}, near: {}, free: {} };
  const cy = mean(loop, 1);
  for (const name of ["sash", "bodice", "skirt"])
    plan.out[name] = outward(kit.parts[name], cy);
  for (const name of ["bodice", "skirt"])
    plan.near[name] = [...new Set(kit.parts[name].source)].filter((i) => {
      const p = kit.parts[name].position;
      if (name === "skirt") return true; // its folds go down to the hem
      return (
        abs(p[i * 3 + 2] - z) < 0.24 &&
        hypot(p[i * 3], p[i * 3 + 1] - cy) < 0.21
      );
    });
  // folds do not run up into the sleeves
  const arms = new Set(
    Object.entries(kit.joint ?? {})
      .filter(([name]) => /^(upper|lower)arm/.test(name))
      .map(([, j]) => j),
  );
  for (const name of ["bodice", "skirt"])
    plan.free[name] = new Map(
      plan.near[name].map((i) => {
        let arm = 0;
        for (let c = 0; c < 4; c++)
          if (arms.has(kit.parts[name].joints[i * 4 + c]))
            arm += kit.parts[name].weights[i * 4 + c] / 255;
        return [i, 1 - smooth(0.05, 0.4, arm)];
      }),
    );
  const at = measure(
    plan,
    Object.fromEntries(
      Object.entries(kit.parts).map(([n, p]) => [n, p.position]),
    ),
  );
  if (!at.waist || !at.edge.bodice || !at.edge.skirt) return kit;
  // -- how high in the sash each of its vertices is, -1 to 1
  plan.across = new Map(
    loop.map((i) => {
      const [a, , up] = at.polar(sash.position, i);
      return [
        i,
        min(
          1,
          max(
            -1,
            ((up - round_the_waist(at.middle, a)) /
              round_the_waist(at.half, a)) *
              NARROWER,
          ),
        ),
      ];
    }),
  );
  // its two edges run clean, and what lies between is spread evenly
  const near = neighbours(sash),
    inner = [];
  for (const [i, u] of plan.across)
    if (abs(u) > 0.8) plan.across.set(i, u < 0 ? -1 : 1);
    else inner.push(i);
  for (let pass = 0; pass < 3; pass++)
    for (const i of inner) {
      const list = [...near[i]].filter((k) => plan.across.has(k));
      if (list.length)
        plan.across.set(
          i,
          list.reduce((sum, k) => sum + plan.across.get(k), 0) / list.length,
        );
    }
  // a dent in the kit's sash can make a vertex look the wrong way: its neighbours know better
  for (let pass = 0; pass < 2; pass++)
    for (const i of inner) {
      const list = [...near[i]],
        same = list.filter((k) => plan.out.sash[k] === plan.out.sash[i]).length;
      if (same * 2 < list.length) plan.out.sash[i] = 1 - plan.out.sash[i];
    }
  // -- weights: one set for every direction round the waist
  const held = Array.from({ length: BINS }, () => new Map());
  for (const i of loop) {
    const [a] = at.polar(sash.position, i);
    for (let b = 0; b < BINS; b++) {
      const d = abs(((bin_of(a) - b + BINS * 1.5) % BINS) - BINS / 2);
      if (d < 5) weigh(held[b], sash, i, exp(-((d / 2) ** 2)));
    }
  }
  for (const map of held) {
    const sum = [...map.values()].reduce((s, x) => s + x, 0);
    for (const [j, w] of map) map.set(j, w / sum);
  }
  const hold = (part, i, a, much) => {
    if (much <= 0) return;
    const all = new Map(),
      b = bin_of(a),
      t = b - floor(b);
    weigh(all, part, i, 1 - much);
    for (const [ring, by] of [
      [held[floor(b) % BINS], 1 - t],
      [held[(floor(b) + 1) % BINS], t],
    ])
      for (const [j, w] of ring) all.set(j, (all.get(j) ?? 0) + w * by * much);
    put_weights(part, i, all);
  };
  for (const part of [sash, bodice, skirt]) {
    part.weights = part.weights.slice();
    part.joints = part.joints.slice();
  }
  for (const i of loop) hold(sash, i, at.polar(sash.position, i)[0], 1);
  for (const name of ["bodice", "skirt"])
    for (const i of plan.near[name]) {
      const [a, , up] = at.polar(kit.parts[name].position, i),
        off =
          abs(up - round_the_waist(at.middle, a)) - round_the_waist(at.half, a);
      hold(
        kit.parts[name],
        i,
        a,
        1 - smooth(0, name === "bodice" ? 0.035 : HELD, off),
      );
    }
  plans.set(kit.parts, plan);
  return kit;
}

/**
 * Ties the sash tight on one docent. Changes `parts` in place, before they are scaled, and
 * returns how light each vertex of the cloth is: less between the folds and beside the sash.
 */
export function tie_sash(kit, parts, name = "") {
  const plan = plans.get(kit.parts);
  if (!plan) return {};
  const at = measure(plan, parts);
  if (!at.waist || !at.edge.bodice || !at.edge.skirt) return {};
  const tight = at.waist.map((r) => r - TAKEN_IN),
    place = (list, i, a, r, z) => {
      list[i * 3] = sin(a) * r;
      list[i * 3 + 1] = at.cy - cos(a) * r;
      list[i * 3 + 2] = z;
    };
  /** How far the cloth is drawn in (below 0) at a height off the sash's edge. */
  const drawn = (a, off) => {
    const [front, side] = REACH,
      t = min(1, max(0, off / (side + (front - side) * max(0, cos(a)) ** 2)));
    return (
      (round_the_waist(tight, a) + 0.0008 - round_the_waist(at.edge.bodice, a)) *
      (1 - t) ** 2 *
      (1 + t)
    );
  };
  const centre = [0, 1, 2].map(
      (c) =>
        plan.knot.reduce((s, i) => s + parts.sash[i * 3 + c], 0) /
        (plan.knot.length || 1),
    ),
    tied = atan2(centre[0], at.cy - centre[1]),
    folds = {};
  for (const side of ["bodice", "skirt"])
    folds[side] = gather(chance_of(`${name} ${side}`), {
      uneven: side === "skirt" ? 1 : 0,
      slack: (a) =>
        round_the_waist(at.edge[side], a) - round_the_waist(tight, a),
      radius: tight.reduce((sum, r) => sum + r, 0) / BINS,
      tied,
    });
  // -- the skirt hangs in loose folds, that grow out of those at the sash
  const loose = drape(chance_of(`${name} hem`), folds.skirt),
    hem = ring(
      plan.near.skirt.map((i) => {
        const [a, , z] = at.polar(parts.skirt, i);
        return [a, z];
      }),
      6,
      min,
    ),
    under = (a) => round_the_waist(at.middle, a) - round_the_waist(at.half, a),
    down = (a, z) =>
      min(1, max(0, (under(a) - z) / (under(a) - round_the_waist(hem, a)))),
    // the waves go on as loose folds; those between hang on longer than above the sash, and run right into them
    small = folds.skirt
      .filter((fold) => fold.size !== "large")
      .map((fold) => ({
        ...fold,
        long: fold.long * 1.7,
        feeds: fold.feeds * 1.25,
      })),
    trim = kit.parts.skirt.masks?.trim,
    out = plan.near.skirt
      .filter((i) => plan.out.skirt[i] && !trim?.[i])
      .map((i) => at.polar(parts.skirt, i))
      .map(([a, r, z]) => [a, r, down(a, z)]),
    /** How far out the skirt was, `t` of the way down, evened over its own folds. */
    before = (t, passes) =>
      ring(
        out.filter(([, , at]) => abs(at - t) < 0.12),
        passes,
      ),
    steps = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => before(t, 3)),
    was = (a, t) => {
      const i = min(steps.length - 2, floor(t * (steps.length - 1))),
        [p, q] = [steps[i], steps[i + 1]].map((list) => round_the_waist(list, a));
      return p + (q - p) * (t * (steps.length - 1) - i);
    },
    hips = before(HIPS, 24),
    edge = before(1, 24),
    /** One line from the sash over the hips to the hem: what the folds of the skirt lie on. */
    line = (a, t) => {
      const from = round_the_waist(tight, a) + 0.0008,
        to = round_the_waist(edge, a),
        full = round_the_waist(hips, a) - from - (to - from) * HIPS;
      return (
        from +
        (to - from) * t +
        min(0.028, max(0.003, ROUND * full)) * 6.75 * t * (1 - t) ** 2
      );
    },
    /** The outside of the skirt in direction `a`, `z` high: [how far out, how high its folds, how deep in a hollow]. */
    skirt = (a, z) => {
      const t = down(a, z),
        r = line(a, t),
        [height, crease] = rise(small, a, max(0, under(a) - z), r),
        [swell, hollow] = hang(loose, a, t, r);
      return [r, heaped(height + swell, 0.017 + 0.011 * t), max(crease, hollow)];
    };
  const shades = {};
  for (const name of ["bodice", "skirt"]) {
    shades[name] = new Float32Array(kit.parts[name].count).fill(1);
    for (const i of plan.near[name]) {
      const [a, r, z] = at.polar(parts[name], i),
        side = name === "bodice" ? 1 : -1, // the tunic above, its skirt below
        up = side * (z - round_the_waist(at.middle, a)),
        half = round_the_waist(at.half, a),
        off = up - half;
      if (off > LONGEST && side > 0) continue;
      const belt = round_the_waist(tight, a),
        inside = !plan.out[name][i];
      let fold, crease, lies;
      if (side < 0) {
        const [middle, height, hollow] = skirt(a, z);
        fold = height;
        crease = hollow;
        lies =
          middle +
          height * (inside ? LINED : 1) +
          (trim?.[i]
            ? inside
              ? -LAYER
              : TRIM
            : inside
              ? // at the top, where the cloth is gathered closely, it must not come through
                -LINING - 0.01 * (1 - smooth(0.15, 0.5, down(a, z)))
              : 0);
      } else {
        const free = plan.free[name].get(i) ?? 1,
          [height, hollow] = rise(folds[name], a, max(0, off), belt);
        fold = height * free;
        crease = hollow * free;
        lies = r + drawn(a, off) + fold;
      }
      const hidden = belt - UNDER - (inside ? LAYER : 0),
        much = smooth(0.0005, -0.006, off) || 0;
      // what is left of either beyond the middle ends under the sash
      place(
        parts[name],
        i,
        a,
        lies + (hidden - lies) * much,
        up < 0
          ? z - side * up * (1 - min(1, (0.6 * half) / -up))
          : z - (side < 0 ? 0.22 * fold * down(a, z) : 0), // where it stands out the hem hangs lower
      );
      // dark at the edge between the folds, and in the crease along every fold
      const beside = 1 - smooth(0, 0.03, off);
      shades[name][i] =
        (1 - 0.35 * crease) *
        (1 - 0.3 * beside * (1 - smooth(-0.0015, 0.005, fold))) *
        (1 - 0.26 * (1 - smooth(0, 0.007, off)));
    }
  }
  // -- the sash: slack folds along it, that run together at the knot
  const { sash } = parts;
  const random = chance_of(name),
    phase = [random() * TURN, random() * TURN],
    crease = (a, u) =>
      sin(u * 7.5 + 1.1 * sin(a * 2 + phase[0]) + 0.8 * sin(a * 5 + phase[1])) *
      (1 - u ** 4),
    surface = (a, u) => {
      const far = abs(a - tied - TURN * round((a - tied) / TURN)),
        deep = 0.0009 * (1 + exp(-((far / 0.5) ** 2)));
      return (
        round_the_waist(tight, a) +
        THICK * (1 - 0.72 * u ** 4) +
        deep * crease(a, u)
      );
    };
  shades.sash = new Float32Array(kit.parts.sash.count).fill(1);
  for (const i of plan.loop) {
    const [a] = at.polar(sash, i),
      u = plan.across.get(i);
    place(
      sash,
      i,
      a,
      surface(a, u) - (plan.out.sash[i] ? 0 : THICK * 0.6),
      round_the_waist(at.middle, a) + u * round_the_waist(at.half, a),
    );
    shades.sash[i] = 1 - 0.22 * smooth(0.2, -1, crease(a, u)) - 0.12 * u ** 4;
  }
  if (!plan.knot.length) return shades;
  const pulled = surface(tied, 0) - round_the_waist(at.was, tied);
  for (const i of plan.knot) {
    sash[i * 3] += sin(tied) * pulled;
    sash[i * 3 + 1] -= cos(tied) * pulled;
  }
  for (const i of plan.tails) {
    const [a, r, z] = at.polar(sash, i),
      off = round_the_waist(at.middle, a) - round_the_waist(at.half, a) - z,
      free = smooth(-0.01, 0.05, off),
      [lies, height] = skirt(a, z); // the ends lie on the skirt as they did before
    place(
      sash,
      i,
      a,
      r +
        pulled * (1 - free) +
        (lies + max(0, height) - was(a, down(a, z)) + 0.002) * free,
      z,
    );
  }
  return shades;
}
