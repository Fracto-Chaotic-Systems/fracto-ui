import { valid_vertex } from "@fracto/sdk/terrain/GeometryV2.js";

// Percentages are persisted with the horizon and orientation. Older saved
// views have neither field, and should keep the original relief.
export function relief_preferences(saved) {
  const percent = (n) => (Number.isInteger(n) && n >= 0 && n <= 200 ? n : 100);
  const angle = saved?.angle;
  return {
    angle: Number.isInteger(angle) && angle >= -25 && angle <= 30 ? angle : -12,
    side: saved?.side === "topside" ? "topside" : "beneath",
    grey: percent(saved?.grey),
    pattern: percent(saved?.pattern),
  };
}

export function flight_stride(code) {
  if (code.length === 10) return 1;
  return code.length >= 5 ? 2 : 4;
}

// Ease into the shore over four grid intervals. Scatter only from coast
// vertices, so uniformly colored tiles skip the neighborhood search.
function coast_weights(masks, pitch) {
  const weights = new Float32Array(masks.length).fill(1);
  const radius = 4;
  for (let i = 0; i < masks.length; i++) {
    if (masks[i] !== 3) continue;
    const x = i % pitch,
      y = Math.floor(i / pitch);
    for (
      let dy = Math.max(-radius, -y);
      dy <= Math.min(radius, pitch - 1 - y);
      dy++
    )
      for (
        let dx = Math.max(-radius, -x);
        dx <= Math.min(radius, pitch - 1 - x);
        dx++
      ) {
        const d = Math.sqrt(dx * dx + dy * dy) / radius;
        if (d >= 1) continue;
        const j = i + dy * pitch + dx;
        weights[j] = Math.min(weights[j], d * d * (3 - 2 * d));
      }
  }
  return weights;
}

// Classify the full native footprint, including islands between stride samples.
// A triangle containing both classes must be level at every point along the
// coastline. Its three vertices also belong to the adjoining slopes.
export function flight_relief({ patterns, heights, validity }, stride) {
  const side = 256 / stride,
    pitch = side + 1;
  const masks = new Uint8Array(pitch * pitch);
  for (let row = 0; row < side; row++) {
    for (let col = 0; col < side; col++) {
      let nw = 0,
        se = 0;
      for (let y = 0; y <= stride; y++) {
        const v = row * stride + y;
        if (v === 256) break;
        for (let x = 0; x <= stride; x++) {
          const u = col * stride + x;
          if (u === 256 || !valid_vertex(validity, v * 257 + u)) continue;
          const kind = patterns[v * 256 + u] === 0 ? 1 : 2;
          if (x + y <= stride) nw |= kind;
          if (x + y >= stride) se |= kind;
        }
      }
      const a = row * pitch + col;
      masks[a] |= nw;
      masks[a + 1] |= nw | se;
      masks[a + pitch] |= nw | se;
      masks[a + pitch + 1] |= se;
    }
  }
  // Beneath subtracts this attribute from 1. Square the remaining normalized
  // log relief to soften high-iteration slopes near the shared midpoint.
  const weights = coast_weights(masks, pitch);
  const elevation = new Float32Array(heights.length);
  for (let y = 0; y <= side; y++)
    for (let x = 0; x <= side; x++) {
      const i = (y * 257 + x) * stride;
      if (!valid_vertex(validity, i)) continue;
      const mask = masks[y * pitch + x];
      const sign = mask === 1 ? 1 : mask === 2 ? -1 : 0;
      elevation[i] =
        0.5 + sign * 0.5 * weights[y * pitch + x] * (1 - heights[i]) ** 2;
    }
  return { elevation, masks, stride };
}

// The v2 east and south border has heights but no local pattern samples.
// Combine incident classifications when tiles arrive, including four-way
// corners. A known coast remains a coast until the inventory is replaced.
export function join_flight_edges(edges, mesh, attribute) {
  const { bounds, short_code } = mesh.metadata;
  const { masks, stride } = mesh.relief;
  const side = 256 / stride,
    registrations = [];
  function attach(x, y) {
    const i = (y * 257 + x) * stride;
    if (!valid_vertex(mesh.validity, i)) return;
    const re = bounds.left + ((bounds.right - bounds.left) * x) / side;
    const im = bounds.top - ((bounds.top - bounds.bottom) * y) / side;
    const key = stride + "/" + short_code.length + "/" + re + "/" + im;
    let group = edges.get(key);
    if (!group) edges.set(key, (group = new Set()));
    const entry = { attribute, i, mask: masks[y * (side + 1) + x] };
    group.add(entry);
    registrations.push([key, entry]);
    let mask = 0;
    for (const member of group) mask |= member.mask;
    if (group.size === 1) return;
    // The nearer shore on either tile determines the common falloff.
    let shared = 0.5;
    if (mask !== 3) {
      shared = attribute.array[i];
      for (const member of group) {
        const value = member.attribute.array[member.i];
        if (Math.abs(value - 0.5) < Math.abs(shared - 0.5)) shared = value;
      }
    }
    for (const member of group) {
      member.mask = mask;
      if (member.attribute.array[member.i] === shared) continue;
      member.attribute.array[member.i] = shared;
      member.attribute.needsUpdate = true;
    }
  }
  for (let t = 0; t < side; t++) {
    attach(t, 0);
    attach(side, t);
    attach(side - t, side);
    attach(0, side - t);
  }
  return () => {
    for (const [key, entry] of registrations) {
      const group = edges.get(key);
      group.delete(entry);
      if (!group.size) edges.delete(key);
    }
  };
}
