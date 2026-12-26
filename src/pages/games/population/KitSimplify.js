/**
 * Fewer triangles for a mesh of the kit, on the same vertices. Edges are drawn together where
 * that changes the form least (quadric error, Garland and Heckbert 1997), always onto a vertex
 * that is there. So the result is only a shorter list of triangles, which serves every
 * docent: all have the same vertices, each in their own places. Colours, pictures, joints
 * and face shapes stay as they are.
 */
const { abs, sqrt, min, max } = Math;

/** A heap of [cost, from, to, age], the cheapest first, in plain arrays. */
function create_heap() {
  const cost = [],
    from = [],
    to = [],
    age = [];
  const lists = [cost, from, to, age];
  const swap = (a, b) => {
    for (const list of lists) {
      const t = list[a];
      list[a] = list[b];
      list[b] = t;
    }
  };
  return {
    get size() {
      return cost.length;
    },
    push(c, a, b, n) {
      let i = cost.length;
      cost.push(c);
      from.push(a);
      to.push(b);
      age.push(n);
      while (i) {
        const up = (i - 1) >> 1;
        if (cost[up] <= cost[i]) break;
        swap(i, up);
        i = up;
      }
    },
    pop() {
      const out = [cost[0], from[0], to[0], age[0]],
        last = cost.length - 1;
      swap(0, last);
      for (const list of lists) list.pop();
      for (let i = 0; ;) {
        const l = i * 2 + 1,
          r = l + 1;
        let best = i;
        if (l < last && cost[l] < cost[best]) best = l;
        if (r < last && cost[r] < cost[best]) best = r;
        if (best === i) return out;
        swap(i, best);
        i = best;
      }
    },
  };
}

/**
 * `mesh`: { position, source, index, weight? } as in the kit: `index` names drawn vertices,
 * `source` the place each of them has; `weight`: how much a place matters (1 = usual).
 * `goals`: [{ count, error, loose }], ever coarser: triangles to come down to, unless that would
 * change the form by more than `error`; `loose`: seams in the picture may shift. Yields after some work, so that it can be spread over
 * frames; returns [{ index, error }], `error` in the units of `position`.
 */
export function* simplify(mesh, goals, step = 4000) {
  const { position, source, weight } = mesh,
    places = position.length / 3,
    tri = Uint32Array.from(mesh.index),
    faces = tri.length / 3,
    alive = new Uint8Array(faces).fill(1),
    around = Array.from({ length: places }, () => []),
    Q = new Float64Array(places * 10),
    age = new Uint32Array(places),
    out = [];
  let left = 0,
    worst = 0,
    loose = false;
  const p = (v, c) => position[v * 3 + c];
  const normal = (a, b, c) => {
    const ux = p(b, 0) - p(a, 0),
      uy = p(b, 1) - p(a, 1),
      uz = p(b, 2) - p(a, 2),
      vx = p(c, 0) - p(a, 0),
      vy = p(c, 1) - p(a, 1),
      vz = p(c, 2) - p(a, 2);
    return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  };
  const plane = (v, x, y, z, d, by) => {
    const k = v * 10;
    Q[k] += by * x * x;
    Q[k + 1] += by * x * y;
    Q[k + 2] += by * x * z;
    Q[k + 3] += by * x * d;
    Q[k + 4] += by * y * y;
    Q[k + 5] += by * y * z;
    Q[k + 6] += by * y * d;
    Q[k + 7] += by * z * z;
    Q[k + 8] += by * z * d;
    Q[k + 9] += by * d * d;
  };
  const error_at = (q, v) => {
    const k = q * 10,
      x = p(v, 0),
      y = p(v, 1),
      z = p(v, 2);
    return abs(
      Q[k] * x * x +
        2 * Q[k + 1] * x * y +
        2 * Q[k + 2] * x * z +
        2 * Q[k + 3] * x +
        Q[k + 4] * y * y +
        2 * Q[k + 5] * y * z +
        2 * Q[k + 6] * y +
        Q[k + 7] * z * z +
        2 * Q[k + 8] * z +
        Q[k + 9],
    );
  };
  // -- the planes of the faces, weighed by their area; `area` to give an error in metres
  const area = new Float64Array(places),
    borders = new Map();
  for (let f = 0; f < faces; f++) {
    const [a, b, c] = [0, 1, 2].map((k) => source[tri[f * 3 + k]]);
    if (a === b || b === c || c === a) {
      alive[f] = 0;
      continue;
    }
    left++;
    const n = normal(a, b, c),
      l = sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2) || 1e-12;
    for (let k = 0; k < 3; k++) n[k] /= l;
    const d = -(n[0] * p(a, 0) + n[1] * p(a, 1) + n[2] * p(a, 2));
    for (const v of [a, b, c]) {
      plane(v, n[0], n[1], n[2], d, l);
      area[v] += l;
      around[v].push(f);
    }
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const key = min(u, v) * 65536 * 16 + max(u, v);
      if (borders.has(key)) borders.set(key, null);
      else borders.set(key, [u, v, n, l]);
    }
  }
  yield;
  // -- an open edge must keep its line
  for (const border of borders.values()) {
    if (!border) continue;
    const [u, v, n, l] = border,
      e = [0, 1, 2].map((c) => p(v, c) - p(u, c)),
      m = [
        e[1] * n[2] - e[2] * n[1],
        e[2] * n[0] - e[0] * n[2],
        e[0] * n[1] - e[1] * n[0],
      ],
      s = sqrt(m[0] ** 2 + m[1] ** 2 + m[2] ** 2) || 1e-12;
    for (let k = 0; k < 3; k++) m[k] /= s;
    const d = -(m[0] * p(u, 0) + m[1] * p(u, 1) + m[2] * p(u, 2));
    for (const w of [u, v]) plane(w, m[0], m[1], m[2], d, l * 6);
  }
  borders.clear();
  const heap = create_heap();
  /** What it costs to draw `a` onto `b`. A little for the way, or flat parts go to slivers. */
  const cost = (a, b) => {
    const way =
      (p(a, 0) - p(b, 0)) ** 2 +
      (p(a, 1) - p(b, 1)) ** 2 +
      (p(a, 2) - p(b, 2)) ** 2;
    return (
      (error_at(a, b) + error_at(b, b) + 0.004 * way * area[a]) *
      (weight ? weight[a] : 1)
    );
  };
  const offer = (a) => {
    const seen = new Set([a]);
    let best = Infinity,
      to = -1;
    for (const f of around[a])
      if (alive[f])
        for (let k = 0; k < 3; k++) {
          const b = source[tri[f * 3 + k]];
          if (seen.has(b)) continue;
          seen.add(b);
          const c = cost(a, b);
          if (c < best && fits(a, b)) {
            best = c;
            to = b;
          }
        }
    if (to >= 0) heap.push(best, a, to, age[a]);
  };
  const pairs = [];
  /** Whether `a` may go to `b`: no face turns over, and the pictures' seams stay whole. */
  function fits(a, b) {
    pairs.length = 0;
    let shared = 0;
    for (const f of around[a]) {
      if (!alive[f]) continue;
      let ra = -1,
        rb = -1;
      for (let k = 0; k < 3; k++) {
        const r = tri[f * 3 + k];
        if (source[r] === a) ra = r;
        else if (source[r] === b) rb = r;
      }
      if (rb >= 0) {
        shared++;
        if (!pairs.some(([x]) => x === ra)) pairs.push([ra, rb]);
      }
    }
    if (!shared || shared > 2) return false;
    for (const f of around[a]) {
      if (!alive[f]) continue;
      const r = [tri[f * 3], tri[f * 3 + 1], tri[f * 3 + 2]],
        v = r.map((x) => source[x]);
      if (v.includes(b)) continue;
      const k = v.indexOf(a);
      if (!pairs.some(([x]) => x === r[k])) {
        if (!loose) return false;
        pairs.push([r[k], pairs[0][1]]);
      }
      const n = normal(v[0], v[1], v[2]);
      v[k] = b;
      const m = normal(v[0], v[1], v[2]),
        dot = n[0] * m[0] + n[1] * m[1] + n[2] * m[2];
      if (
        dot <=
        0.15 *
          sqrt(
            (n[0] ** 2 + n[1] ** 2 + n[2] ** 2) *
              (m[0] ** 2 + m[1] ** 2 + m[2] ** 2),
          )
      )
        return false;
    }
    return true;
  }
  for (let v = 0; v < places; v++) {
    if (around[v].length) offer(v);
    if (v % step === step - 1) yield;
  }
  const error_of = (c, a, b) =>
    sqrt(c / (weight ? weight[a] : 1) / max(area[a] + area[b], 1e-12));
  let work = 0;
  for (const goal of goals) {
    if (goal.loose && !loose) {
      loose = true;
      for (let v = 0; v < places; v++)
        if (around[v].length) {
          age[v]++;
          offer(v);
        }
      yield;
    }
    const later = [];
    while (left > goal.count && heap.size) {
      const [c, a, b, n] = heap.pop();
      if (n === age[a] && error_of(c, a, b) > (goal.error ?? Infinity)) {
        later.push([c, a, b, n]); // too much for this goal, not for the next
        continue;
      }
      if (n !== age[a] || !fits(a, b)) {
        if (n === age[a]) {
          age[a]++;
          offer(a);
        }
        continue;
      }
      worst = max(worst, error_of(c, a, b));
      const near = new Set();
      for (const f of around[a]) {
        if (!alive[f]) continue;
        const has = [0, 1, 2].some((k) => source[tri[f * 3 + k]] === b);
        if (has) {
          alive[f] = 0;
          left--;
          for (let k = 0; k < 3; k++) near.add(source[tri[f * 3 + k]]);
          continue;
        }
        for (let k = 0; k < 3; k++) {
          const r = tri[f * 3 + k];
          if (source[r] === a) tri[f * 3 + k] = pairs.find(([x]) => x === r)[1];
          else near.add(source[r]);
        }
        around[b].push(f);
      }
      for (let k = 0; k < 10; k++) Q[b * 10 + k] += Q[a * 10 + k];
      area[b] += area[a];
      if (weight) weight[b] = max(weight[a], weight[b]);
      around[a] = [];
      age[a]++;
      around[b] = around[b].filter((f) => alive[f]);
      near.delete(a);
      near.add(b);
      for (const v of near) {
        age[v]++;
        offer(v);
      }
      if (++work % 400 === 0) yield;
    }
    for (const item of later) heap.push(...item);
    const index = new Uint32Array(left * 3);
    let at = 0;
    for (let f = 0; f < faces; f++)
      if (alive[f]) {
        index.set(tri.subarray(f * 3, f * 3 + 3), at);
        at += 3;
      }
    out.push({ index, error: worst });
    yield;
  }
  return out;
}

/** All of it at once. */
export function simplify_now(mesh, goals) {
  const run = simplify(mesh, goals);
  for (;;) {
    const { done, value } = run.next();
    if (done) return value;
  }
}
