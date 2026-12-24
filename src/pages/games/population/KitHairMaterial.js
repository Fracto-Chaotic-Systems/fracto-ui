import * as THREE from "three";
import { HAIR_POINTS } from "./KitMath.js";

const RINGS = HAIR_POINTS - 1;

/** One tapered ribbon, drawn once per strand. */
function ribbon() {
  const at = [],
    index = [];
  for (let s = 0; s < RINGS; s++) at.push(s, -1, 0, s, 1, 0);
  at.push(RINGS, 0, 0);
  for (let s = 0; s < RINGS - 1; s++) {
    const a = s * 2;
    index.push(a, a + 1, a + 3, a, a + 3, a + 2);
  }
  index.push(RINGS * 2 - 2, RINGS * 2 - 1, RINGS * 2);
  return { at: new Float32Array(at), index };
}

const HEAD = `
attribute vec4 strandAway; // from the lock's root; w = lock
attribute vec4 strandFan;  // w = how much shorter than its lock
attribute vec4 strandTwist; // w = width
attribute vec4 strandLook; // tone, width at the root, bare skin at the root, pale
attribute vec2 strandHigh; // how far off its guide, part of the swatch
uniform sampler2D guides;
uniform float bodyScale;
uniform vec3 hairColour, skinColour, swatchColour;
varying vec3 vStrand;
varying vec3 vSwatch; // part of the swatch, place along the strand, which strand
const float RINGS = ${RINGS}.0;
vec4 guide(float s, float row) { return texelFetch(guides, ivec2(int(s), int(strandAway.w) * 3 + int(row)), 0); }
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
  float wide = strandTwist.w * 0.5 * mix(stem, 1.0, smoothstep(0.0, stem < 0.5 ? 0.6 : 0.2, u)) * (1.0 - smoothstep(0.45, 1.05, u));
  strandP += across * position.y * wide;
`;

/** The swatch keeps its colour in the dark, can glow, and sparkles with small lights. */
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
  return swatchColour * (0.26 + 0.8 * swatchLight.x * (0.3 + 0.7 * vSwatch.y) * (0.5 + 0.7 * vSwatch.z))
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
  vSwatch = vec3(strandHigh.y, u, fract(strandTwist.x * 7.13 + strandTwist.y * 3.71));`,
        )
        .replace("#include <begin_vertex>", "vec3 transformed = strandP;");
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
        );
  };
  return material;
}

/** The strands as one draw call. `update(points, normals, turns, clump, lie)` moves them. */
export function create_hair_mesh(
  hair,
  { hair_colour, skin_colour, swatch_colour = [1, 1, 1] },
) {
  const { at, index } = ribbon(),
    { strands, locks } = hair,
    n = strands.length;
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(at, 3));
  geometry.setAttribute(
    "normal",
    new THREE.BufferAttribute(new Float32Array(at.length), 3),
  );
  geometry.setIndex(index);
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
    hairColour: { value: new THREE.Vector3(...hair_colour) },
    skinColour: { value: new THREE.Vector3(...skin_colour) },
    swatchColour: { value: new THREE.Vector3(...swatch_colour) },
    swatchLight: { value: new THREE.Vector3() },
  };
  const mesh = new THREE.Mesh(geometry, hair_material(uniforms));
  mesh.name = "hair";
  mesh.frustumCulled = false; // its real extent is known only to the shader
  return {
    mesh,
    data,
    touch: () => {
      texture.needsUpdate = true;
    },
    light: (glow, sparkle, seconds) => {
      uniforms.swatchLight.value.set(glow, sparkle, seconds);
    },
    dispose: () => {
      geometry.dispose();
      mesh.material.dispose();
      texture.dispose();
    },
  };
}
