/**
 * The inside of the mouth is a cave: little light gets in. The lining of the cheeks and the palate belong to the same
 * skin as the face, and nothing in the game's lights would keep them, or the back teeth, from being
 * as bright as it. So each point has its place: 0 on the face and the front teeth, 1 where nothing shines any more (the
 * rim of the lips, which would else mirror the sky), 2 deep inside, where it is dark. Besides, the upper lip throws a
 * shade on the teeth, or on the gums when they show, wherever it is at the moment. Lengths are those of the kit's own face, in metres, y to the back, z up.
 */
import * as THREE from "three";
import { normals_of } from "./KitGenes.js";
import { neighbours } from "./KitLids.js";
import { REACH, STEPS, heights } from "./KitLidShade.js";
import { smooth } from "./KitMath.js";

const PALATE = [0, -0.075, 1.105]; // a point inside
const MIDDLE = -0.06; // y of the middle of the head
const LINING = [0, 0.004]; // so far behind the lips it begins to be dark; is dark
const CHEEK = [0.004, 0.024]; // the same at the corners, where the flesh of the cheek shows
const LOWER = [0.001, 0.007]; // and on the lower lip
const RIM = [0.001, 0.007]; // on the lips: no shine; as on the face
// round the row of teeth, from its middle: degrees at which it begins to grow darker; at which it is dark
const ROW = [15, 115],
  ROW_MIDDLE = -0.115; // well back, as the lower row is narrower than the upper
const TONGUE = [-0.158, -0.12];
const SHADE = [0.02, 0.115]; // how far below the lip its shade is whole; ends, in shares of `wide`
const ON_LIP = 0.005; // so far out from its edge, in the middle, the lower lip has its colour
const LIP = 0.016; // so far out from the edge the skin is measured
const AROUND = 0.03; // so far it belongs to the lips at all
const known = new WeakMap(),
  linings = new WeakMap(),
  sides = new WeakMap(),
  edges = new WeakMap();

/** The skin inside the mouth, from the palate out to the lips: vertex -> metres behind them; on the lips themselves, less than 0. */
export function lining_of(part) {
  if (!linings.has(part)) linings.set(part, find_lining(part));
  return linings.get(part);
}

function find_lining(part) {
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
        if (!inside.has(k) && d < LIP && d < (out.get(k) ?? Infinity)) {
          out.set(k, d);
          next.add(k);
        }
      }
    last = [...next];
  }
  for (const [i, d] of out) inside.set(i, -d);
  return inside;
}

const half_width = (part) =>
  Math.max(...lip_edges(part).upper.map((i) => part.position[i * 3]));
const at_corner = (x, wide) => smooth(0.7, 0.95, Math.abs(x) / wide);

/** For each vertex of a part of the kit (`body`, `teeth` or `tongue`), how deep in the mouth it is, 0 to 2; null for parts that are not in it. */
export function mouth_depth(part, name) {
  if (known.has(part)) return known.get(part);
  let deep = null;
  const { position, index, source, count } = part;
  if (name === "body") {
    deep = new Float32Array(count);
    const lips = lips_of(part),
      wide = half_width(part);
    for (const [i, d] of lining_of(part)) {
      const x = position[i * 3],
        // the cheek has a thickness: at the corners the light goes a little way round it, and over the lower lip
        corner = at_corner(x, wide),
        below = lips.get(i)?.lip === "lower",
        [from, to] = LINING.map((far, k) =>
          Math.max(far, corner * CHEEK[k], below ? LOWER[k] : 0),
        );
      deep[i] = d > 0 ? 1 + smooth(from, to, d) : 1 - smooth(...RIM, -d);
    }
  } else if (name === "teeth" || name === "tongue") {
    const normal = normals_of(position, index, source);
    deep = Float32Array.from({ length: count }, (_, i) => {
      const [x, y] = position.subarray(i * 3, i * 3 + 3);
      if (name === "tongue") return 1.5 + 0.5 * smooth(...TONGUE, y);
      const round = (Math.atan2(Math.abs(x), ROW_MIDDLE - y) * 180) / Math.PI,
        out = [x, y + 0.11],
        // the backs of the teeth face the dark
        facing =
          (normal[i * 3] * out[0] + normal[i * 3 + 1] * out[1]) /
          Math.hypot(...out);
      const dark = Math.max(
        Math.min(1, Math.max(0, (round - ROW[0]) / (ROW[1] - ROW[0]))),
        0.35 * smooth(0.5, 1, -facing),
      );
      return dark + Math.min(1, 4 * dark);
    });
  }
  known.set(part, deep);
  return deep;
}

/** The vertex of the skin that shows the colour of the lips: in the middle of the lower one; -1 for a face without lips. */
export function lip_place(part) {
  let [best, least] = [-1, Infinity];
  for (const [i, { lip, far }] of lips_of(part)) {
    if (lip !== "lower" || (lining_of(part).get(i) ?? -1) > 0) continue;
    const off = Math.hypot(part.position[i * 3], far - ON_LIP);
    if (off < least) [best, least] = [i, off];
  }
  return best;
}

/** For a surface of skin, per vertex: how deep in the mouth it is, the tint of the lips (red; green and blue in one number), and how near the corners of the mouth. */
export function flesh_places(part, surface, total) {
  const deep = mouth_places(part, surface, total),
    from = surface.source.indexOf(lip_place(part)),
    tint = [0, 1, 2].map((c) =>
      Math.round(255 * Math.min(1, from < 0 ? 1 : surface.color[from * 3 + c])),
    ),
    wide = half_width(part),
    corner = (i) => at_corner(part.position[i * 3], wide),
    out = new Float32Array(total * 4);
  for (let i = 0; i < total; i++) {
    out[i * 4] = deep[i];
    out[i * 4 + 1] = tint[0];
    out[i * 4 + 2] = tint[1] * 256 + tint[2];
    out[i * 4 + 3] = i < surface.count ? corner(surface.source[i]) : 0;
  }
  return out;
}

/** The same for the vertices of a surface made from that part; `total` of the whole mesh. */
export function mouth_places(part, { name, source, count }, total) {
  const deep = mouth_depth(part, name),
    out = new Float32Array(total);
  if (deep) for (let i = 0; i < count; i++) out[i] = deep[source[i]];
  return out;
}

/** The edges of both lips, each from corner to corner: vertices of the kit's skin. */
export function lip_edges(part) {
  if (!edges.has(part)) {
    const normal = normals_of(part.position, part.index, part.source);
    const line = (faces) =>
      [...lining_of(part)]
        .filter(([i, d]) => d === 0 && normal[i * 3 + 2] * faces > 0)
        .map(([i]) => i)
        .sort((a, b) => part.position[a * 3] - part.position[b * 3]);
    edges.set(part, { upper: line(-1), lower: line(1) });
  }
  return edges.get(part);
}

/**
 * The skin about the mouth, inside and out: vertex -> { lip, far }: which lip it goes with, and metres from the edge of that. At rest the lips overlap, so
 * that is found along the skin.
 */
export function lips_of(part) {
  if (sides.has(part)) return sides.get(part);
  const { position } = part,
    near = neighbours(part),
    out = new Map();
  let last = [];
  for (const [lip, row] of Object.entries(lip_edges(part)))
    for (const i of row) {
      out.set(i, { lip, far: 0 });
      last.push(i);
    }
  while (last.length) {
    const next = new Set();
    for (const i of last)
      for (const k of near[i]) {
        const far =
          out.get(i).far +
          Math.hypot(
            ...[0, 1, 2].map((c) => position[i * 3 + c] - position[k * 3 + c]),
          );
        if (far < AROUND && far < (out.get(k)?.far ?? Infinity)) {
          out.set(k, { lip: out.get(i).lip, far });
          next.add(k);
        }
      }
    last = [...next];
  }
  // round the corners the nearest edge may be that of the other lip; outside, above is above
  const depth = lining_of(part),
    line = Object.values(lip_edges(part)).map((row) => {
      const at = row.map((i) => [position[i * 3], position[i * 3 + 2]]);
      return (x) => {
        const k = at.findIndex(([own]) => own >= x);
        if (k <= 0) return at.at(k)?.[1] ?? 0;
        const [a, b] = [at[k - 1], at[k]];
        return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1);
      };
    });
  for (const [i, item] of out)
    if (item.far > 0 && (depth.get(i) ?? -1) <= 0) {
      const [x, , z] = position.subarray(i * 3, i * 3 + 3);
      item.lip = z > (line[0](x) + line[1](x)) / 2 ? "upper" : "lower";
    }
  sides.set(part, out);
  return out;
}

/**
 * Follows the upper lip of one docent, as `lid_shade` does the lids. `skin`: its mesh, whose first vertices are those
 * of `source`. `upper`: heights of the lip at even steps over `wide` metres to either side.
 */
export function lip_shade(kit, skin, source) {
  const upper = new Float32Array(STEPS).fill(9),
    at = new Map();
  source.forEach((s, i) => at.has(s) || at.set(s, i));
  const line = lip_edges(kit.parts.body)
      .upper.filter((v) => at.has(v))
      .map((v) => at.get(v) * 3),
    rest = skin.geometry.attributes.position.array,
    moves = skin.geometry.morphAttributes.position ?? [];
  if (line.length < 3) return { upper, wide: 1, follow() {} };
  // the corners go outward in a smile
  const wide = 1.4 * Math.max(...line.map((k) => Math.abs(rest[k]))),
    stirs = moves.map(({ array }) =>
      line.some((k) => Math.hypot(array[k], array[k + 1], array[k + 2]) > 1e-6),
    );
  const follow = () => {
    const active = moves.flatMap(({ array }, m) => {
      const by = skin.morphTargetInfluences[m];
      return stirs[m] && Math.abs(by) > 1e-4 ? [[array, by]] : [];
    });
    heights(
      line.map((k) =>
        [0, 2].map((c) => {
          let x = rest[k + c];
          for (const [array, by] of active) x += array[k + c] * by;
          return c ? x : (x / wide) * REACH;
        }),
      ),
      upper,
      0,
    );
  };
  follow();
  return { upper, wide, follow };
}

/** Teeth, gums and tongue of one docent, in the dark of its mouth and in the shade of its lip (`lip_shade`). */
export function shade_mouth(material, lips) {
  material.onBeforeCompile = (shader) => {
    draw_mouth(shader);
    Object.assign(shader.uniforms, {
      lipUpper: { value: lips.upper },
      lipWide: { value: lips.wide },
    });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vInMouth;")
      .replace(
        "#include <morphtarget_vertex>",
        "#include <morphtarget_vertex>\n  vInMouth = transformed.xz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float lipUpper[${STEPS}];
uniform float lipWide;
varying vec2 vInMouth;
// 1 right under the lip, 0 a little below
float lipShade() {
  float s = clamp((vInMouth.x / lipWide + 1.0) * 0.5, 0.0, 0.9999) * ${STEPS - 1}.0;
  int i = int(s);
  float below = mix(lipUpper[i], lipUpper[i + 1], fract(s)) - vInMouth.y;
  return 1.0 - smoothstep(${SHADE[0].toFixed(3)}, ${SHADE[1].toFixed(3)}, below / lipWide);
}`,
      )
      .replace(
        "vec3 outgoingLight =",
        "float underLip = lipShade();\n  totalSpecular *= 1.0 - underLip;\n  vec3 outgoingLight =",
      )
      .replace(
        "#include <opaque_fragment>",
        "outgoingLight *= mix(vec3(1.0), vec3(0.32, 0.23, 0.22), underLip);\n#include <opaque_fragment>",
      );
  };
}

/**
 * The reverse of the lining and of the lips, dark: where it turns over in a wide mouth, one would else look through the head. Only the vertices of these: a small
 * mesh, with their joints and face shapes. `geometry`: of the skin, with its `mouthDeep`; `part` and `source`: whose skin it is. Not of
 * the lower lip: nothing is seen through that, and where it is thin its reverse would come out in front.
 */
export function mouth_back(geometry, part, source) {
  const { attributes, morphAttributes, index } = geometry,
    { array: places, itemSize: each } = attributes.mouthDeep,
    own = new Map(),
    faces = [];
  const lips = lips_of(part),
    lower = (v) => lips.get(source[v])?.lip === "lower";
  for (let i = 0; i < index.count; i += 3) {
    const face = [0, 1, 2].map((k) => index.array[i + k]);
    if (face.some((v) => places[v * each] < 1) || face.every(lower)) continue;
    for (const v of face) {
      if (!own.has(v)) own.set(v, own.size);
      faces.push(own.get(v));
    }
  }
  const pick = ({ array, itemSize, normalized, name }) => {
    const out = new array.constructor(own.size * itemSize);
    for (const [v, at] of own)
      for (let c = 0; c < itemSize; c++)
        out[at * itemSize + c] = array[v * itemSize + c];
    const made = new THREE.BufferAttribute(out, itemSize, normalized);
    made.name = name;
    return made;
  };
  const made = new THREE.BufferGeometry();
  for (const name of ["position", "skinIndex", "skinWeight"])
    made.setAttribute(name, pick(attributes[name]));
  if (morphAttributes.position) {
    made.morphAttributes.position = morphAttributes.position.map(pick);
    made.morphTargetsRelative = true;
  }
  made.setIndex(faces);
  return made;
}

/**
 * Takes the light away in there, shine and all, for a shader of Three.js. `flesh`: for the skin, where on its picture the lips are ([u, v]): what
 * shows of the inside has their colour, and darkens inward through red.
 */
export function draw_mouth(shader, flesh) {
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      flesh
        ? "#include <common>\nattribute vec4 mouthDeep;\nvarying float vMouthDeep;\nvarying vec3 vLipTint;\nvarying float vMouthCorner;"
        : "#include <common>\nattribute float mouthDeep;\nvarying float vMouthDeep;",
    )
    .replace(
      "#include <begin_vertex>",
      flesh
        ? "#include <begin_vertex>\n  vMouthDeep = mouthDeep.x;\n  vLipTint = vec3(mouthDeep.y, floor(mouthDeep.z / 256.0), mod(mouthDeep.z, 256.0)) / 255.0;\n  vMouthCorner = mouthDeep.w;"
        : "#include <begin_vertex>\n  vMouthDeep = mouthDeep;",
    );
  if (flesh) {
    shader.uniforms.lipPlace = { value: new THREE.Vector2(...flesh) };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vLipTint;\nvarying float vMouthCorner;\nuniform vec2 lipPlace;",
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
#ifdef USE_MAP
  // at rest only inside; a smile turns the edge of the corners outward
  float lipFlesh = max(smoothstep(0.95, 1.15, vMouthDeep), smoothstep(0.3 - 0.2 * vMouthCorner, 1.0 - 0.3 * vMouthCorner, vMouthDeep) * clamp(vSmile.w, 0.0, 1.0));
  if (lipFlesh > 0.002)
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.86, 0.86) * diffuse * vLipTint * textureLod(map, lipPlace, 4.0).rgb, lipFlesh);
#endif`,
      );
  }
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
      flesh
        ? `float mouthIn = clamp(vMouthDeep - 1.0, 0.0, 1.0),
    mouthTurns = vMouthCorner * clamp(vSmile.w, 0.0, 1.0) * smoothstep(0.55, 1.05, vMouthDeep);
  outgoingLight *= mix(
    mix(vec3(1.0), vec3(0.5, 0.26, 0.26), max(smoothstep(0.0, 0.5, mouthIn), 0.62 * mouthTurns)),
    mix(vec3(0.05, 0.018, 0.016), vec3(0.17, 0.05, 0.05), vMouthCorner),
    smoothstep(0.3, 1.0, mouthIn));
#include <opaque_fragment>`
        : "outgoingLight *= mix(vec3(1.0), vec3(0.05, 0.018, 0.016), clamp(vMouthDeep - 1.0, 0.0, 1.0));\n#include <opaque_fragment>",
    );
}
