import * as THREE from "three";
import { HAIR_POINTS } from "./KitMath.js";
import { SATIN, SATIN_VARYING, SATIN_VERTEX } from "./KitSatin.js";

const RINGS = HAIR_POINTS - 1;

/** One tapered ribbon, drawn once per strand. */
function ribbon() {
  const at = [];
  for (let s = 0; s < RINGS; s++) at.push(s, -1, 0, s, 1, 0);
  at.push(RINGS, 0, 0);
  // every ring, or every so many; the last one always, before the tip
  const index_of = (step) => {
    const index = [];
    let a = 0;
    for (let s = step; a < RINGS - 1; s += step) {
      const b = Math.min(s, RINGS - 1);
      index.push(a * 2, a * 2 + 1, b * 2 + 1, a * 2, b * 2 + 1, b * 2);
      a = b;
    }
    index.push(RINGS * 2 - 2, RINGS * 2 - 1, RINGS * 2);
    return index;
  };
  return { at: new Float32Array(at), index_of };
}

/** Strands so that the first of them, however many, are the swatch and then some of every lock. */
function in_order(strands) {
  const sizes = new Map(),
    seen = new Map();
  for (const { lock } of strands) sizes.set(lock, (sizes.get(lock) ?? 0) + 1);
  return strands
    .map((strand, i) => {
      const k = seen.get(strand.lock) ?? 0;
      seen.set(strand.lock, k + 1);
      const dice = (Math.sin(strand.lock * 78.233 + 1) * 43758.5453) % 1;
      return {
        strand,
        i,
        turn: strand.swatch
          ? -1
          : (k + Math.abs(dice)) / sizes.get(strand.lock),
      };
    })
    .sort((a, b) => a.turn - b.turn || a.i - b.i)
    .map(({ strand }) => strand);
}

const HEAD = `
attribute vec4 strandAway; // from the lock's root; w = lock
attribute vec4 strandFan;  // w = how much shorter than its lock
attribute vec4 strandTwist; // w = width
attribute vec4 strandLook; // tone, width at the root, bare skin at the root, pale
attribute vec2 strandHigh; // how far off its guide, part of the swatch
uniform sampler2D guides;
uniform float bodyScale;
uniform float fuller; // where fewer strands are drawn, each is wider
uniform int silkRow; // the middle guide of the swatch, or -1
uniform vec3 silkOut; // out of the skin at its foot
uniform vec3 hairColour, skinColour, swatchColour;
varying vec3 vStrand;
varying vec3 vSwatch; // part of the swatch, place along the strand, which strand
const float RINGS = ${RINGS}.0;
vec4 guide(float s, float row) { return texelFetch(guides, ivec2(int(s), int(strandAway.w) * 3 + int(row)), 0); }
vec3 guide_(int s, int row) { return texelFetch(guides, ivec2(s, silkRow * 3 + row), 0).xyz; }
vec4 along(float t, float row) {
  float at = t * RINGS, i = min(floor(at), RINGS - 1.0);
  return mix(guide(i, row), guide(i + 1.0, row), at - i);
}
`;
const BODY = `
  float u = position.x / RINGS;
  float t = u * (1.0 - strandFan.w);
  vec4 g = along(t, 0.0), gn = along(t, 1.0);
  float clump = g.w, lie = gn.w;
  mat3 turn = mat3(guide(0.0, 2.0).xyz, guide(1.0, 2.0).xyz, guide(2.0, 2.0).xyz);
  vec3 strandN = normalize(gn.xyz);
  float belly = sin(3.14159265 * t);
  vec3 strandP = g.xyz + turn * strandAway.xyz * (1.0 - clump * smoothstep(0.05, 0.85, t))
    + turn * strandFan.xyz * 0.0032 * belly * (1.0 - 0.8 * lie)
    + strandN * (strandHigh.x * belly * 0.8 * (1.0 - 0.7 * lie) + lie * mix(0.0068, 0.0045, smoothstep(0.0, 0.6, t)));
  float e = 0.5 / RINGS;
  vec3 tangent = normalize(along(min(t + e, 1.0), 0.0).xyz - along(max(t - e, 0.0), 0.0).xyz + 1e-7);
  vec3 across = normalize(cross(tangent, strandN) + 0.22 * strandTwist.xyz);
  float stem = strandLook.y;
  float wide = strandTwist.w * 0.5 * mix(fuller, 1.0, strandHigh.y) * mix(stem, 1.0, smoothstep(0.0, stem < 0.5 ? 0.6 : 0.2, u)) * (1.0 - smoothstep(0.45, 1.05, u));
  strandP += across * position.y * wide;
  // other hair goes under the swatch where they cross
  if (strandHigh.y < 0.5 && silkRow >= 0) {
    // every stretch of the ribbon has its say, by how near it is, and all of it fades out: a
    // limit or a choice of the nearest would make hairs leap when the ribbon stirs
    float all_ = 0.0, most = 0.0;
    // at its foot the ribbon stands on edge: there "over it" is away from the skin
    vec3 foot = mat3(guide_(0, 2), guide_(1, 2), guide_(2, 2)) * silkOut;
    vec3 under = vec3(0.0);
    for (int s = 0; s < ${RINGS}; s++) {
      vec3 a = guide_(s, 0), b = guide_(s + 1, 0);
      vec3 ab = b - a, v = strandP - a;
      float f = clamp(dot(v, ab) / max(dot(ab, ab), 1e-9), 0.0, 1.0);
      vec3 n = normalize(mix(guide_(s, 1), guide_(s + 1, 1), f));
      n = normalize(mix(foot, n, smoothstep(0.1, 0.45, (float(s) + f) / RINGS)));
      v -= ab * f;
      float h = dot(v, n), aside = length(v - n * h);
      float much = (1.0 - smoothstep(0.02, 0.06, aside)) * (1.0 - smoothstep(0.03, 0.1, h));
      float near = aside * aside + 0.0001, say = much / (near * near);
      under -= n * max(0.0, h + 0.003) * say;
      all_ += say;
      most = max(most, much);
    }
    if (all_ > 0.0) strandP += under / all_ * most;
  }
`;

/** The swatch can glow, and sparkles with small lights; how it shines: KitSatin.js. */
const LIGHT = `
varying vec3 vStrand;
varying vec3 vSwatch;
uniform vec3 swatchColour;
uniform vec3 swatchLight; // glow, sparkle, seconds
vec3 swatch_light() {
  if (vSwatch.x < 0.5) return vec3(0.0);
  float spot = floor(vSwatch.y * 14.0), id = floor(vSwatch.z * 61.0);
  float dice = fract(sin(spot * 12.9898 + id * 78.233) * 43758.5453);
  float along = 1.0 - abs(fract(vSwatch.y * 14.0) - 0.5) * 2.0;
  float blink = pow(max(0.0, sin(swatchLight.z * (1.6 + 1.7 * dice) + dice * 40.0)), 16.0);
  float spark = step(0.55, dice) * blink * smoothstep(0.1, 0.8, along);
  return swatchColour * (0.02 + 0.8 * swatchLight.x * (0.3 + 0.7 * vSwatch.y) * (0.5 + 0.7 * vSwatch.z))
    + mix(swatchColour, vec3(1.0), 0.65) * spark * 2.6 * swatchLight.y;
}
`;

/** Material that turns guide curves (a small texture) into thousands of strands. */
function hair_material(uniforms) {
  const material = new THREE.MeshStandardMaterial({
    roughness: 0.62,
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      HEAD +
      SATIN_VARYING +
      shader.vertexShader
        .replace(
          "#include <beginnormal_vertex>",
          `${BODY}
  vec3 own = cross(tangent, across);
  own *= dot(own, strandN) < 0.0 ? -1.0 : 1.0;
  vec3 objectNormal = normalize(strandN * 0.72 + own * 0.38);
  float shade = strandLook.x * (0.66 + 0.46 * u);
  float bare = strandLook.z * (1.0 - smoothstep(0.0, 0.65, u));
  vStrand = mix(mix(hairColour * shade, skinColour * 0.7, bare), vec3(0.6, 0.56, 0.5) * strandLook.x, strandLook.w * 0.75);
  vStrand = mix(vStrand, swatchColour * mix(shade, 1.0, 0.35), strandHigh.y);
  ${SATIN_VERTEX}
  vSwatch = vec3(strandHigh.y, mix(u, t, strandHigh.y), fract(strandTwist.x * 7.13 + strandTwist.y * 3.71));`,
        )
        .replace("#include <begin_vertex>", "vec3 transformed = strandP;")
        // single hairs that stray over the swatch do not cover it: it counts as nearer
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>
  if (strandHigh.y > 0.5) {
    vec4 nearer = projectionMatrix * vec4(mvPosition.xyz * (1.0 - min(0.5, mix(0.018, 0.012, u) / length(mvPosition.xyz))), 1.0);
    gl_Position.z = nearer.z / nearer.w * gl_Position.w;
  }`,
        );
    shader.fragmentShader =
      LIGHT +
      shader.fragmentShader
        .replace(
          "#include <color_fragment>",
          "#include <color_fragment>\n  diffuseColor.rgb *= vStrand;",
        )
        .replace(
          "#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\n  totalEmissiveRadiance += swatch_light();",
        )
        // both faces of a strand are lit like the hair it is part of
        .replace(
          "#include <normal_fragment_begin>",
          "#include <normal_fragment_begin>\n  normal = normalize(vNormal);",
        )
        .replace(
          "#include <lights_physical_pars_fragment>",
          (all) => all + SATIN,
        )
        .replace(
          "#include <opaque_fragment>",
          "if (vSwatch.x > 0.5) outgoingLight = silk(vViewPosition) + totalEmissiveRadiance;\n#include <opaque_fragment>",
        );
  };
  return material;
}

/** The same strands, in plain white: for the outline of the figure (`FigureGlow.js`). */
const silhouette_material = (uniforms) =>
  new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `${HEAD}
void main() {
${BODY}
  gl_Position = projectionMatrix * modelViewMatrix * vec4(strandP, 1.0);
}`,
    fragmentShader: "void main() { gl_FragColor = vec4(1.0); }",
    side: THREE.DoubleSide,
    toneMapped: false,
  });

/** The strands as one draw call. `update(points, normals, turns, clump, lie)` moves them. */
export function create_hair_mesh(
  hair,
  { hair_colour, skin_colour, swatch_colour = [1, 1, 1], swatch_seed = 0 },
) {
  const { at, index_of } = ribbon(),
    { locks } = hair,
    strands = in_order(hair.strands),
    satin = strands.filter(({ swatch }) => swatch).length,
    n = strands.length;
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(at, 3));
  geometry.setAttribute(
    "normal",
    new THREE.BufferAttribute(new Float32Array(at.length), 3),
  );
  const lists = new Map(); // rings left out → triangles of one strand
  const list_of = (step) => {
    if (!lists.has(step))
      lists.set(
        step,
        new THREE.BufferAttribute(new Uint16Array(index_of(step)), 1),
      );
    return lists.get(step);
  };
  const count_of = (most) => satin + Math.min(n - satin, most);
  geometry.setIndex(list_of(1));
  geometry.instanceCount = n;
  const rows = (name, size, get) => {
    const list = new Float32Array(n * size);
    strands.forEach((s, i) => list.set(get(s), i * size));
    geometry.setAttribute(name, new THREE.InstancedBufferAttribute(list, size));
  };
  rows("strandAway", 4, (s) => [...s.away, s.lock]);
  rows("strandFan", 4, (s) => [...s.fan, s.short]);
  rows("strandTwist", 4, (s) => [...s.twist, s.width]);
  rows("strandLook", 4, (s) => [s.tone, s.stem, s.bare, s.pale]);
  rows("strandHigh", 2, (s) => [s.high, s.swatch]);
  const data = new Float32Array(HAIR_POINTS * locks.length * 3 * 4),
    texture = new THREE.DataTexture(
      data,
      HAIR_POINTS,
      locks.length * 3,
      THREE.RGBAFormat,
      THREE.FloatType,
    );
  const uniforms = {
    guides: { value: texture },
    bodyScale: { value: 1 },
    fuller: { value: 1 },
    hairColour: { value: new THREE.Vector3(...hair_colour) },
    skinColour: { value: new THREE.Vector3(...skin_colour) },
    swatchColour: { value: new THREE.Vector3(...swatch_colour) },
    swatchLight: { value: new THREE.Vector3() },
    silkSeed: { value: swatch_seed },
    silkOut: {
      value: new THREE.Vector3(...(hair.swatch?.normal ?? [0, 0, 1])),
    },
    silkRow: {
      value: hair.swatch ? hair.swatch.first + (hair.swatch.count >> 1) : -1,
    },
  };
  const mesh = new THREE.Mesh(geometry, hair_material(uniforms));
  mesh.name = "hair";
  mesh.userData.silhouette = silhouette_material(uniforms);
  mesh.frustumCulled = false; // its real extent is known only to the shader
  return {
    mesh,
    data,
    touch: () => {
      texture.needsUpdate = true;
    },
    /** Draws a part of the strands, with fewer rings (`HAIR` in KitDetail.js). */
    detail: ({ strands: most, rings }) => {
      geometry.setIndex(list_of(rings));
      geometry.instanceCount = count_of(most);
      uniforms.fuller.value =
        ((count_of(most) - satin) / Math.max(1, n - satin) || 1) ** -0.9;
    },
    triangles: ({ strands: most, rings }) =>
      (count_of(most) * list_of(rings).count) / 3,
    light: (glow, sparkle, seconds) => {
      uniforms.swatchLight.value.set(glow, sparkle, seconds);
    },
    dispose: () => {
      geometry.dispose();
      mesh.material.dispose();
      mesh.userData.silhouette.dispose();
      texture.dispose();
    },
  };
}
