/**
 * Living hair, grown by rule: locks follow a style's flow over this individual's
 * own head, grow longer with age, and are walked again for every state the hair can
 * take (startled, wrapped, standing ...). Only these guide curves exist; the many
 * strands between them are drawn by the graphics card (KitHairMaterial.js).
 *
 * A port of skills/character-archetype/scripts/hairdo.py and the hairstyle part
 * of build_character.py; keep the two in step. The coloured swatch is the game's own
 * (KitSwatch.js). Axes as in the kit: x left,
 * -y front, z up, metres.
 */
import { HAIR_POINTS, smooth } from "./KitMath.js";
import { RIBBON_ROWS, swatch_row } from "./KitSwatch.js";

const SEGS = HAIR_POINTS - 1;
const { abs, min, max, hypot, sin, cos, tanh, sign, sqrt, PI, floor } = Math;

const unit = (v) => {
  const l = hypot(v[0], v[1], v[2]) || 1e-9;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const calm = (style) => min(1, max(0, style.sleek ?? 0));

/** Repeatable random numbers from a name: the same individual, the same hair. */
export function random_of(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  const next = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = (mean = 0, spread = 1) =>
    mean + spread * sqrt(-2 * Math.log(1 - next())) * cos(2 * PI * next());
  return {
    next,
    normal,
    uniform: (a, b) => a + (b - a) * next(),
    normals: (spread = 1) => [
      normal(0, spread),
      normal(0, spread),
      normal(0, spread),
    ],
  };
}

/** Nearest surface point by vertex, in a grid. */
export class Surface {
  constructor(lists, cell = 0.02) {
    this.cell = cell;
    this.grid = new Map();
    this.p = [];
    this.n = [];
    for (const { position, normal, pick } of lists)
      for (let i = 0; i < position.length / 3; i++) {
        if (pick && !pick(i)) continue;
        const at = [0, 1, 2].map((c) => position[i * 3 + c]);
        const key = this.key(...at.map((x) => floor(x / cell)));
        if (!this.grid.has(key)) this.grid.set(key, []);
        this.grid.get(key).push(this.p.length);
        this.p.push(at);
        this.n.push([0, 1, 2].map((c) => normal[i * 3 + c]));
      }
  }
  key(x, y, z) {
    return (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
  }
  nearest(p) {
    const c = p.map((x) => floor(x / this.cell));
    let best = -1,
      far = Infinity;
    for (let r = 0; r < 8; r++) {
      for (let x = -r; x <= r; x++)
        for (let y = -r; y <= r; y++)
          for (let z = -r; z <= r; z++) {
            if (max(abs(x), abs(y), abs(z)) !== r) continue;
            const list = this.grid.get(this.key(c[0] + x, c[1] + y, c[2] + z));
            if (!list) continue;
            for (const i of list) {
              const q = this.p[i],
                d =
                  (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2;
              if (d < far) {
                far = d;
                best = i;
              }
            }
          }
      if (best >= 0 && far <= (r * this.cell) ** 2) break;
    }
    return best;
  }
}

/** What hair collides with, and what it must keep clear of. */
class Body {
  constructor(surface, ears, face_y, brow_z, centre, radius) {
    Object.assign(this, { surface, ears, face_y, brow_z, centre, radius });
  }
  /** `over_ears`: may lie on an ear, where hair otherwise goes round it. */
  settle(p, layer, under_chin, over_ears) {
    for (const { c, r } of over_ears ? [] : this.ears) {
      if ((p[0] - c[0]) * sign(c[0]) <= -r[0]) continue;
      let y = (p[1] - c[1]) / r[1],
        z = (p[2] - c[2]) / r[2];
      if (hypot(y, z) >= 1) continue;
      y += 1e-6;
      z += 1e-6;
      if (z < 0.35) y = abs(y) + 0.25; // low: round behind the lobe
      const l = hypot(y, z);
      p[1] = c[1] + (y / l) * r[1];
      p[2] = c[2] + (z / l) * r[2];
    }
    const { radius: R, brow_z } = this;
    if (!under_chin && p[2] < brow_z + 0.35 * R)
      p[1] = max(
        p[1],
        this.face_y - 0.55 * R * smooth(brow_z, brow_z + 0.35 * R, p[2]),
      );
    const i = this.surface.nearest(p);
    if (i < 0) return unit([0, 1, 2].map((k) => p[k] - this.centre[k]));
    const q = this.surface.p[i],
      n = this.surface.n[i];
    const gap =
      (p[0] - q[0]) * n[0] + (p[1] - q[1]) * n[1] + (p[2] - q[2]) * n[2];
    if (gap < layer) for (let k = 0; k < 3; k++) p[k] += n[k] * (layer - gap);
    const away = unit([0, 1, 2].map((k) => p[k] - this.centre[k]));
    return unit([0, 1, 2].map((k) => n[k] * 0.4 + away[k] * 0.6));
  }
}

/** Combing direction at a point round the head, for one style. */
function flow(style, { centre: c, radius: R }, part) {
  return (p) => {
    const q = [0, 1, 2].map((k) => (p[k] - c[k]) / R);
    const top = smooth(-0.2, 0.7, q[2]),
      front = 1 - smooth(-0.75, 0, q[1]),
      past = smooth(0.2, 1, q[1]);
    const radial = unit([q[0] + 1e-6, q[1] + 1e-6, q[2] * 0.25 + 1e-6]);
    const back = max(style.back, 0.6 * front); // over the forehead hair always leaves the face
    const d = radial.map((x) => x * style.out);
    d[1] += back * (1 - 0.75 * past);
    d[2] += style.up * (0.35 + 0.65 * top) - 0.35 * back * past;
    d[0] +=
      tanh((q[0] - part) / 0.15) * style.side * (0.4 + 0.6 * top) +
      style.lean * top +
      (style.push ?? 0);
    if (style.gather)
      d[0] -= tanh(q[0] / 0.22) * style.gather * smooth(-0.1, 0.55, q[1]);
    d[0] -= q[1] * style.swirl;
    d[1] += q[0] * style.swirl;
    return unit(d);
  };
}

/** Guide curves of one growth in one state: points and normals per lock. */
function walk(growth, style, body, part) {
  const lie = calm(style),
    base = flow(style, body, part),
    { segs, under } = growth;
  const lift = min(0.95, growth.lift * (1 - 0.6 * lie) + (style.lift ?? 0)),
    g0 = max(0, style.gravity),
    stand = style.stand ?? 0,
    dt = 1 / segs;
  return growth.locks.map((lock) => {
    const aim = (p) => {
      const d = base(p);
      return unit(d.map((x, k) => x + lock.bias[k] * (1 - 0.85 * lie)));
    };
    const { root, normal, length } = lock,
      layer = lock.layer * (1 - 0.6 * lie);
    const start = aim(root);
    let d = unit(start.map((x, k) => x * (1 - lift) + normal[k] * lift)),
      p = root.map((x, k) => x + normal[k] * 0.001),
      nor = normal,
      axis;
    const pts = [p.map((x, k) => x - normal[k] * 0.003)],
      nors = [normal];
    for (let s = 1; s <= segs; s++) {
      const t = s / segs,
        g = min(1, g0 * t ** 1.15),
        a = aim(p);
      let want = unit([
        a[0] * (1 - g) + nor[0] * 0.8 * stand,
        a[1] * (1 - g) + nor[1] * 0.8 * stand,
        a[2] * (1 - g) - g + nor[2] * 0.8 * stand,
      ]);
      if (style.fore) {
        // up first, then over toward the front, the tip turning down; only the crown
        const high = smooth(0.15, 0.75, (p[2] - body.centre[2]) / body.radius);
        want[1] -= high * style.fore * 3.6 * smooth(0.2, 0.8, t);
        want[2] -= high * style.fore * 2.4 * smooth(0.6, 1, t);
        want = unit(want);
      }
      const free = min(0.92, 0.33 * style.curl) * t ** 0.6;
      d = unit(
        d.map((x, k) => x * (0.5 + 0.5 * free) + want[k] * (0.5 - 0.5 * free)),
      );
      if (s === 1) axis = unit(cross(d, nor).map((x) => x + 1e-6));
      const along = dot(axis, d),
        side = unit(axis.map((x, k) => x - d[k] * along + 1e-6)),
        out = cross(side, d);
      const roll =
        style.curl * t ** 1.2 * dt * 2.2 * lock.turn +
        style.flick * smooth(0.45, 1, t) * dt * 2.2;
      d = unit(d.map((x, k) => x * cos(roll) + out[k] * sin(roll)));
      const sway = style.wave * 0.75 * sin(lock.phase + t * 7),
        step = unit(d.map((x, k) => x + side[k] * sway));
      p = p.map((x, k) => x + step[k] * length * dt);
      nor = body.settle(p, layer * smooth(0, 0.3, t), under);
      pts.push([...p]);
      nors.push(nor);
    }
    if (style.roll !== undefined)
      // water: crests run from the brow to the nape and out along the strands
      for (let s = 1; s <= segs; s++) {
        const t = s / segs,
          size =
            (growth.vivid ?? 1) *
            (0.011 + 0.125 * length) *
            (1 - 0.5 * lie) *
            smooth(0.08, 0.7, t),
          q = (pts[s][1] - body.centre[1]) / body.radius,
          wave = cos(2 * PI * (0.62 * q + 0.55 * t) - style.roll);
        for (let k = 0; k < 3; k++) pts[s][k] += nors[s][k] * size * wave;
        body.settle(pts[s], 0.0012 + 0.0062 * lie, under);
      }
    for (let pass = 0; pass < 3; pass++) {
      // hair bends, it does not fold
      const was = pts.map((q) => [...q]);
      for (let s = 1; s < segs; s++)
        for (let k = 0; k < 3; k++)
          pts[s][k] = 0.5 * was[s][k] + 0.25 * (was[s - 1][k] + was[s + 1][k]);
    }
    return { pts, nors };
  });
}

/** The style as it is while a movement holds. */
export function in_state(style, change, answer = 1, scalp = true) {
  if (change.set)
    return {
      ...style,
      ...(scalp || !change.mane ? change.set : change.mane),
    };
  const out = { ...style };
  for (const [key, value] of Object.entries(change))
    out[key] = (out[key] ?? 0) + value * answer;
  if (change.clear) out.lean *= 0.3;
  return out;
}

/** How far a lifetime's growth has gone, 0 (young adult) to 1 (elder). */
export const grown = (genome) => smooth(0, 1, (genome.age - 0.52) / 0.4);

function sampler(rng, triangles, weight, count) {
  const sum = new Float64Array(triangles.length);
  let total = 0;
  triangles.forEach((_, i) => (sum[i] = total += weight[i]));
  const out = [];
  if (total <= 0) return out;
  for (let n = 0; n < floor(count); n++) {
    const x = rng.next() * total;
    let lo = 0,
      hi = sum.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sum[mid] <= x) lo = mid + 1;
      else hi = mid;
    }
    let a = rng.next(),
      b = rng.next();
    if (a + b > 1) {
      a = 1 - a;
      b = 1 - b;
    }
    out.push({ f: lo, bc: [1 - a - b, a, b] });
  }
  return out;
}

function make_growth(rng, body, roots, options) {
  const { locks, layer, width, stem } = options;
  const n = roots.length,
    count = max(3, min(floor(locks), n));
  const far = (a, b) =>
    hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
  // spread-out lock centres: farthest-point choice
  const pick = [floor(rng.next() * n)],
    dist = roots.map((r) => far(r, roots[pick[0]]));
  while (pick.length < count) {
    let best = 0,
      top = -1;
    for (let i = 0; i < n; i++) {
      const x = dist[i] * rng.uniform(0.75, 1);
      if (x > top) {
        top = x;
        best = i;
      }
    }
    pick.push(best);
    for (let i = 0; i < n; i++)
      dist[i] = min(dist[i], far(roots[i], roots[best]));
  }
  const list = pick.map((i) => {
    const r = roots[i];
    return {
      root: r.p,
      normal: r.n,
      vertex: r.vertex,
      length: r.length * rng.uniform(0.78, 1.14),
      layer: layer * rng.uniform(0.35, 1),
      phase:
        (7 * (r.p[0] + 0.6 * r.p[1] + 0.5 * r.p[2])) / body.radius +
        rng.normal(0, 0.4),
      turn: rng.uniform(0.7, 1.15),
      bias: rng.normals(0.13),
      tone: rng.uniform(-1, 1),
    };
  });
  const strands = roots.map((r) => {
    let lock = 0,
      near = Infinity;
    list.forEach((item, i) => {
      const d = far(r, { p: item.root });
      if (d < near) {
        near = d;
        lock = i;
      }
    });
    return {
      lock,
      away: r.p.map((x, k) => x - list[lock].root[k]),
      short: rng.uniform(0, 0.3) ** 1.3,
      fan: rng.normals(),
      high: rng.next() * layer,
      twist: rng.normals(),
      width: width * rng.uniform(0.7, 1.25),
      tone: 0.92 + 0.13 * list[lock].tone + 0.1 * rng.uniform(-1, 1),
      stem,
    };
  });
  return { ...options, locks: list, strands };
}

/**
 * Grows an individual's head hair.
 * `head`: { position, normal, template, index, source, masks, cloth: {position, normal} }.
 * Returns locks (guide points per state) and strands, ready for the renderer.
 */
export function grow_hair(kit, genome, head, seed) {
  const rng = random_of(`${seed}|hair`);
  const { styles, states, defaults } = kit.hair,
    g = genome;
  const V = (i) => [0, 1, 2].map((c) => head.position[i * 3 + c]),
    T = (i) => [0, 1, 2].map((c) => head.template[i * 3 + c]);
  const count = head.position.length / 3,
    size = g.stature / 1.3,
    old = grown(g);
  // -- the style, then what is this individual's own
  const own = { ...defaults, ...styles[g["hair.style"]] };
  const turn = g["hair.part"] < 0 ? 1 : -1;
  own.lean = own.lean * turn + g["hair.lean"];
  own.swirl *= turn;
  for (const key of ["wave", "curl", "flick"])
    own[key] = max(0, own[key] + g[`hair.${key}`] * (key === "curl" ? 1.6 : 1));
  own.out += g["hair.out"];
  const L = (0.085 + 0.27 * old) * size * own.length * g["hair.length"],
    volume = (0.014 + 0.026 * old) * size * own.volume * g["hair.volume"];
  own.gravity *= 0.85 + 0.45 * old;
  const mark = (x, y, z) => {
    let best = 0,
      far = Infinity;
    for (let i = 0; i < count; i++) {
      const t = T(i),
        d = (t[0] - x) ** 2 + (t[1] - y) ** 2 + (t[2] - z) ** 2;
      if (d < far) {
        far = d;
        best = i;
      }
    }
    return V(best);
  };
  const ears = [1, -1].map((s) => {
    const lo = [9, 9, 9],
      hi = [-9, -9, -9];
    for (let i = 0; i < count; i++)
      if (head.masks.ear[i] > 0.5 && T(i)[0] * s > 0)
        V(i).forEach((x, k) => {
          lo[k] = min(lo[k], x);
          hi[k] = max(hi[k], x);
        });
    return {
      c: lo.map((x, k) => (x + hi[k]) / 2),
      r: lo.map((x, k) => (hi[k] - x) * [0.6, 0.76, 0.66][k]),
    };
  });
  const crown = mark(0, -0.02, 1.667),
    centre = mark(0, 0.02, 1.5).map((x, k) => (x + crown[k]) / 2),
    R = hypot(...crown.map((x, k) => x - centre[k]));
  const skin = { ...head, pick: (i) => T(i)[2] > 1.05 && abs(T(i)[0]) < 0.3 },
    rest_of = [
      ears,
      mark(0.07, -0.055, 1.56)[1],
      mark(0.03, -0.13, 1.6)[2],
      centre,
      R,
    ];
  const body = new Body(
      new Surface([skin, ...(head.cloth ? [head.cloth] : [])]),
      ...rest_of,
    ),
    bare = new Body(new Surface([skin]), ...rest_of); // what lies inside the clothes
  // -- where hair grows, chosen on the template so it never moves with a gene
  const triangles = [];
  for (let t = 0; t < head.index.length; t += 3)
    triangles.push([0, 1, 2].map((k) => head.source[head.index[t + k]]));
  const mid = triangles.map((f) => {
    const p = f.map(T);
    return [0, 1, 2].map((k) => (p[0][k] + p[1][k] + p[2][k]) / 3);
  });
  const area = triangles.map((f) => {
    const [a, b, c] = f.map(V);
    return (
      hypot(
        ...cross(
          b.map((x, k) => x - a[k]),
          c.map((x, k) => x - a[k]),
        ),
      ) / 2
    );
  });
  const roots_in = (density, amount, length) =>
    sampler(
      rng,
      triangles,
      triangles.map((f, i) => area[i] * density(mid[i], f)),
      amount,
    ).map(({ f, bc }) => {
      const tri = triangles[f],
        blend = (get) =>
          tri
            .map(get)
            .reduce(
              (sum, v, j) => sum.map((x, k) => x + v[k] * bc[j]),
              [0, 0, 0],
            );
      const p = blend(V);
      return {
        p,
        n: unit(blend((i) => [0, 1, 2].map((c) => head.normal[i * 3 + c]))),
        vertex: tri[bc.indexOf(max(...bc))],
        length: length(p, mid[f]),
      };
    });
  const growths = [],
    part = g["hair.part"] * 0.5;
  const rise = flow(own, body, part);
  const hairline = (t) =>
    (1 - 0.15 * (1 - smooth(-0.09, -0.02, t[1]))) *
    (1 -
      0.7 * (1 - smooth(1.575, 1.6, t[2])) * (1 - smooth(-0.03, -0.005, t[1])));
  const grows = (_, f) => min(...f.map((i) => head.masks.roots[i])),
    long = (edge) => (p, t) => {
      const q = p.map((x, k) => (x - centre[k]) / R);
      let l = L * edge(t);
      l *=
        1 +
        own.crest * Math.exp(-((q[0] / 0.28) ** 2)) * smooth(0.1, 0.7, q[2]);
      l *=
        1 +
        own.wings *
          Math.exp(-(((abs(q[0]) - 0.8) / 0.3) ** 2)) *
          smooth(-0.5, 0, q[1]);
      const up = min(1, max(0, rise(p)[2]));
      return l * (1 - 0.42 * up * (1 - 0.5 * min(1, own.curl / 3)));
    };
  const scalp = roots_in(grows, 1500 + 700 * old, long(hairline));
  const place = kit.hair.swatches?.placements[g["hair.swatch"]];
  growths.push([
    make_growth(rng, body, scalp, {
      locks: own.locks * g["hair.locks"],
      layer: volume,
      segs: 9,
      lift: 0.42,
      width: 0.0082 * size,
      stem: 0.55,
      scalp: true,
    }),
    own,
    0.7,
  ]);
  const quiet = {
    out: 0,
    lean: 0,
    swirl: 0,
    curl: 0,
    flick: 0,
    wave: own.wave * 0.3,
    sleek: 1,
  };
  // -- the nape: short, close to the skin, and so down inside the collar (user, 2026-12-24)
  const nape = roots_in(
    (t) =>
      abs(t[0]) < 0.1 && t[2] > 1.447
        ? smooth(-0.012, 0.012, t[1]) * (1 - smooth(1.48, 1.51, t[2]))
        : 0,
    420 + 160 * min(1.3, old * g["hair.neck"]),
    () => 0.026 * size,
  );
  if (nape.length > 3)
    growths.push([
      {
        ...make_growth(rng, bare, nape, {
          locks: 30,
          layer: 0.003 * size,
          segs: 6,
          lift: 0.05,
          width: 0.0045 * size,
          stem: 0.12,
        }),
        body: bare,
        tucked: true,
        fur: true,
      },
      {
        ...own,
        ...quiet,
        back: 0,
        up: -1,
        side: 0,
        gravity: 1,
        clump: 0.6,
      },
      0.2,
    ]);
  // -- the ruff: under the jaw and round the neck, front and sides; never on the face
  const full =
    0.6 +
    0.4 * min(1.3, 0.35 + old * 1.1) * min(1.5, 0.4 + 0.6 * g["hair.chin"]);
  const cloth = head.cloth && new Surface([head.cloth]);
  /** Whether the garment lies over a piece of skin: no fur grows through it. */
  const covered = (f) => {
    if (!cloth) return false;
    const [p, n] = [V, (i) => [0, 1, 2].map((c) => head.normal[i * 3 + c])].map(
        (get) =>
          f
            .map(get)
            .reduce((sum, v) => sum.map((x, k) => x + v[k] / 3), [0, 0, 0]),
      ),
      i = cloth.nearest(p);
    if (i < 0) return false;
    const to = cloth.p[i].map((x, k) => x - p[k]),
      out = dot(to, n),
      beside = Math.sqrt(max(0, dot(to, to) - out * out));
    return out > -0.004 && beside < 0.007 * size && out < 0.05;
  };
  const ruff = roots_in(
    (t, f) => {
      if (abs(t[0]) >= 0.125 || t[2] <= 1.335 || t[2] > 1.465) return 0;
      const down =
          (head.normal[f[0] * 3 + 2] +
            head.normal[f[1] * 3 + 2] +
            head.normal[f[2] * 3 + 2]) /
          3,
        // from behind the chin back, so that it never becomes a beard
        jaw =
          (1 - smooth(1.448, 1.462, t[2])) *
          (1 - smooth(-0.4, -0.1, down)) *
          smooth(-0.098, -0.07, t[1]),
        neck =
          smooth(1.335, 1.385, t[2]) *
          (1 - smooth(1.438, 1.448, t[2])) *
          smooth(-0.1, -0.085, t[1]);
      const amount =
        max(0.8 * jaw, neck) *
        (1 - smooth(-0.02, 0.002, t[1])) *
        (1 - smooth(0.085, 0.11, abs(t[0])));
      return amount > 0 && covered(f) ? 0 : amount;
    },
    3000 * full,
    // longer toward the sides, where it runs back to the shoulders
    (_, t) =>
      (0.034 + 0.034 * full) *
      size *
      (0.8 + 0.4 * smooth(0.02, 0.07, abs(t[0]))) *
      // short by the garment, so that no tip comes through moving shoulders
      (1 -
        (0.12 + 0.6 * smooth(0.055, 0.09, abs(t[0]))) *
          (1 - smooth(1.39, 1.435, t[2]))),
  );
  if (ruff.length > 3)
    growths.push([
      make_growth(rng, body, ruff, {
        locks: 150,
        layer: 0.017 * size,
        segs: 6,
        lift: 0.4,
        width: 0.0044 * size,
        stem: 0.12,
        under: true,
        fur: true,
      }),
      {
        ...own,
        ...quiet,
        back: 0.1,
        up: -0.8,
        side: 0.4,
        gravity: 0.6,
        clump: 0.66,
        flick: 0.2,
        wings: 0,
        crest: 0,
        sleek: 0.45,
      },
      0.5,
    ]);
  // -- the swatch: a ribbon from one thin row, as long as the rest of the hair
  let ribbon = null;
  if (place) {
    const wide = g["hair.swatch_row"] / 100, // the gene is in centimetres
      row = swatch_row(place, g["hair.swatch_turn"], wide, centre, scalp);
    let vertex = 0,
      far = Infinity;
    for (let i = 0; i < count; i++) {
      const d = hypot(...V(i).map((x, k) => x - row.root[k]));
      if (d < far) {
        far = d;
        vertex = i;
      }
    }
    const lock = {
      root: row.root,
      normal: row.normal,
      vertex,
      length: long(() => 1)(row.root),
      layer: volume * 1.25 + 0.005 * size,
      phase: rng.uniform(0, 6.28),
      turn: 1,
      bias: [0, 0, 0],
    };
    const strands = Array.from({ length: 64 }, () => {
      const u = rng.uniform(-0.5, 0.5),
        at = Math.round((u + 0.5) * (RIBBON_ROWS - 1)),
        off = (u + 0.5 - at / (RIBBON_ROWS - 1)) * wide;
      return {
        lock: at,
        away: row.line.map((x) => x * off + rng.normal(0, 0.0003)),
        short: 0.02 + 0.5 * u * u + rng.uniform(0, 0.05),
        fan: [0, 0, 0],
        high: 0,
        twist: rng.normals(0.25),
        width: 0.0015 * rng.uniform(0.7, 1.3),
        tone: rng.uniform(0.86, 1.1),
        stem: 1,
      };
    });
    ribbon = {
      ...row,
      wide,
      lift: volume * 0.95 + 0.004 * size,
      layer: volume * 1.15 + 0.005 * size,
      seed: rng.uniform(0, 6.28),
    };
    growths.push([
      {
        locks: Array(RIBBON_ROWS).fill(lock),
        strands,
        segs: 9,
        lift: 0.42,
        swatch: true,
        vivid: 1.25,
      },
      { ...own, clump: 0 },
      0.9,
    ]);
  }
  return pack(growths, states, body, part, own, rng, g, ribbon);
}

const resample = (list, segs) =>
  Array.from({ length: HAIR_POINTS }, (_, s) => {
    const at = (s / SEGS) * segs,
      i = min(segs - 1, floor(at)),
      f = at - i;
    return list[i].map((x, k) => x * (1 - f) + list[i + 1][k] * f);
  });

/**
 * Lays the swatch along the locks beside it, in every state of the hair, at its own
 * length and just above them: whatever they do, it goes with them.
 */
function follow_neighbours({ root, normal, lift }, growths, rest, moves) {
  const first = growths
      .slice(0, -1)
      .reduce((sum, [growth]) => sum + growth.locks.length, 0),
    own = growths.at(-1)[0].locks,
    width = HAIR_POINTS * 3,
    near = growths[0][0].locks
      .map((lock, row) => ({
        row,
        d: hypot(...lock.root.map((x, k) => x - root[k])),
      }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3)
      .map(({ row, d }) => ({ row, w: 1 / (d + 0.004) }));
  const total = near.reduce((sum, { w }) => sum + w, 0);
  const curve = (state) => {
    const get = (row, s, k) => {
      const i = row * width + s * 3 + k;
      return rest.points[i] + (state ? state.points[i] : 0);
    };
    const line = Array.from({ length: HAIR_POINTS }, (_, s) =>
      [0, 1, 2].map(
        (k) =>
          near.reduce(
            (sum, { row, w }) => sum + (get(row, s, k) - get(row, 0, k)) * w,
            0,
          ) / total,
      ),
    );
    const long = line
      .slice(1)
      .reduce(
        (sum, p, i) => sum + hypot(...p.map((x, k) => x - line[i][k])),
        0,
      );
    return line.flatMap((p, s) =>
      p.map(
        (x, k) =>
          root[k] +
          (x * own[0].length) / (long || 1) +
          normal[k] * lift * smooth(0, 0.3, s / SEGS),
      ),
    );
  };
  const still = curve(null);
  for (let row = first; row < first + own.length; row++)
    rest.points.set(still, row * width);
  for (const state of Object.values(moves)) {
    const there = curve(state).map((x, i) => x - still[i]);
    for (let row = first; row < first + own.length; row++)
      state.points.set(there, row * width);
  }
}

/** Everything as flat numbers: guides per state, then one row per strand. */
function pack(growths, states, body, part, own, rng, genome, ribbon) {
  const locks = growths.flatMap(([growth, style]) =>
    growth.locks.map((lock) => ({
      vertex: lock.vertex,
      sleek: calm(style),
      fur: !!growth.fur, // short: goes with the skin it grows from
    })),
  );
  const one_state = (change) => {
    const points = new Float32Array(locks.length * HAIR_POINTS * 3),
      normals = new Float32Array(points.length),
      clump = new Float32Array(locks.length),
      lie = new Float32Array(locks.length);
    let row = 0;
    for (const [growth, style, answer] of growths) {
      // what is tucked into the garment stays there, whatever the hair does
      const now =
        change && !growth.tucked
          ? in_state(
              style,
              change,
              answer / 0.7,
              !!(growth.scalp || growth.swatch),
            )
          : style;
      for (const { pts, nors } of walk(
        growth,
        now,
        growth.body ?? body,
        part,
      )) {
        points.set(resample(pts, growth.segs).flat(), row * HAIR_POINTS * 3);
        normals.set(resample(nors, growth.segs).flat(), row * HAIR_POINTS * 3);
        clump[row] = now.clump;
        lie[row] = calm(now);
        row += 1;
      }
    }
    return { points, normals, clump, lie };
  };
  const rest = one_state(null);
  const moves = Object.fromEntries(
    Object.entries(states).map(([name, change]) => {
      const state = one_state(change);
      for (const key of ["points", "normals", "clump", "lie"])
        for (let i = 0; i < state[key].length; i++)
          state[key][i] -= rest[key][i];
      return [name, state];
    }),
  );
  if (ribbon) follow_neighbours(ribbon, growths, rest, moves);
  const strands = [],
    pale = floor(rng.next() * 1e6);
  let first = 0,
    swatch = null;
  for (const [growth, style] of growths) {
    const n = growth.locks.length;
    if (growth.swatch) swatch = { ...ribbon, first, count: n, body };
    for (const s of growth.strands)
      strands.push({
        ...s,
        lock: first + s.lock,
        bare: calm(style),
        pale:
          genome["hair.streak"] &&
          growth.scalp &&
          (s.lock === pale % n || s.lock === (pale + 1) % n)
            ? 1
            : 0,
        swatch: growth.swatch ? 1 : 0,
      });
    first += n;
  }
  return { locks, rest, moves, strands, swatch };
}
