/**
 * The inside of the mouth is a cave: little light gets in. The lining of the cheeks and the palate belong to the same
 * skin as the face, and nothing in the game's lights would keep them, or the back teeth, from being
 * as bright as it. So each point has its place: 0 on the face and the front teeth, 1 where nothing shines any more (the
 * rim of the lips, which would else mirror the sky), 2 deep inside, where it is dark. Lengths are those of the kit's own face, in metres, y to the back, z up.
 */
import { normals_of } from "./KitGenes.js";
import { neighbours } from "./KitLids.js";
import { smooth } from "./KitMath.js";

const PALATE = [0, -0.075, 1.105]; // a point inside
const MIDDLE = -0.06; // y of the middle of the head
const LINING = [0, 0.004]; // so far behind the lips it begins to be dark; is dark
const RIM = [0.001, 0.007]; // on the lips: no shine; as on the face
const TEETH = [-0.162, -0.132]; // y of the front ones; of the first that are in the dark
const GUMS = [1.066, 1.084]; // z, in the shade of the upper lip
const TONGUE = [-0.158, -0.12];
const known = new WeakMap();

/** The skin inside the mouth, from the palate out to the lips: vertex -> metres behind them; on the lips themselves, less than 0. */
export function lining_of(part) {
  const { position, index, source, count } = part,
    normal = normals_of(position, index, source),
    near = neighbours(part),
    at = (i) => position.subarray(i * 3, i * 3 + 3),
    apart = (i, k) => Math.hypot(...at(i).map((x, c) => x - at(k)[c]));
  // the lips are where the skin begins to face outward
  const outside = (i) => {
    const [x, y] = at(i),
      out = [x, y - MIDDLE];
    return (
      y < -0.1 &&
      (normal[i * 3] * out[0] + normal[i * 3 + 1] * out[1]) /
        Math.hypot(...out) >
        0.05
    );
  };
  let first = -1,
    best = 0.02;
  for (let i = 0; i < count; i++) {
    const d = near[i]?.size
      ? Math.hypot(...at(i).map((x, c) => x - PALATE[c]))
      : Infinity;
    if (d < best) [first, best] = [i, d];
  }
  const inside = new Map();
  if (first < 0) return inside;
  let edge = [];
  const waiting = [first],
    seen = new Set(waiting);
  while (waiting.length) {
    const i = waiting.pop();
    if (outside(i)) {
      edge.push(i);
      continue;
    }
    inside.set(i, Infinity);
    for (const k of near[i])
      if (!seen.has(k)) {
        seen.add(k);
        waiting.push(k);
      }
  }
  const rim = edge;
  // from the lips inward, along the skin
  const far = new Map(edge.map((i) => [i, 0]));
  while (edge.length) {
    const next = new Set();
    for (const i of edge)
      for (const k of near[i]) {
        const d = far.get(i) + apart(i, k);
        if (inside.has(k) && d < (far.get(k) ?? Infinity)) {
          far.set(k, d);
          next.add(k);
        }
      }
    edge = [...next];
  }
  for (const i of inside.keys()) inside.set(i, far.get(i) ?? Infinity);
  // and outward over the lips
  const out = new Map(rim.map((i) => [i, 0]));
  let last = rim;
  while (last.length) {
    const next = new Set();
    for (const i of last)
      for (const k of near[i]) {
        const d = out.get(i) + apart(i, k);
        if (!inside.has(k) && d < RIM[1] && d < (out.get(k) ?? Infinity)) {
          out.set(k, d);
          next.add(k);
        }
      }
    last = [...next];
  }
  for (const [i, d] of out) inside.set(i, -d);
  return inside;
}

/** For each vertex of a part of the kit (`body`, `teeth` or `tongue`), how deep in the mouth it is, 0 to 2; null for parts that are not in it. */
export function mouth_depth(part, name) {
  if (known.has(part)) return known.get(part);
  let deep = null;
  const { position, index, source, count } = part;
  if (name === "body") {
    deep = new Float32Array(count);
    for (const [i, d] of lining_of(part))
      deep[i] = d > 0 ? 1 + smooth(...LINING, d) : 1 - smooth(...RIM, -d);
  } else if (name === "teeth" || name === "tongue") {
    const normal = normals_of(position, index, source);
    deep = Float32Array.from({ length: count }, (_, i) => {
      const [x, y, z] = position.subarray(i * 3, i * 3 + 3);
      if (name === "tongue") return 1.5 + 0.5 * smooth(...TONGUE, y);
      const out = [x, y + 0.11],
        // the backs of the teeth face the dark
        facing =
          (normal[i * 3] * out[0] + normal[i * 3 + 1] * out[1]) /
          Math.hypot(...out);
      const dark = Math.max(
        smooth(...TEETH, y),
        smooth(0, 0.6, -facing),
        0.45 * smooth(...GUMS, z),
      );
      return dark + Math.min(1, 4 * dark);
    });
  }
  known.set(part, deep);
  return deep;
}

/** The same for the vertices of a surface made from that part; `total` of the whole mesh. */
export function mouth_places(part, { name, source, count }, total) {
  const deep = mouth_depth(part, name),
    out = new Float32Array(total);
  if (deep) for (let i = 0; i < count; i++) out[i] = deep[source[i]];
  return out;
}

/** Takes the light away in there, shine and all, for a shader of Three.js. */
export function draw_mouth(shader) {
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      "#include <common>\nattribute float mouthDeep;\nvarying float vMouthDeep;",
    )
    .replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\n  vMouthDeep = mouthDeep;",
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "#include <common>",
      "#include <common>\nvarying float vMouthDeep;",
    )
    .replace(
      "vec3 outgoingLight =",
      "totalSpecular *= 1.0 - clamp(vMouthDeep, 0.0, 1.0);\n  vec3 outgoingLight =",
    )
    .replace(
      "#include <opaque_fragment>",
      "outgoingLight *= mix(vec3(1.0), vec3(0.05, 0.018, 0.016), clamp(vMouthDeep - 1.0, 0.0, 1.0));\n#include <opaque_fragment>",
    );
}
