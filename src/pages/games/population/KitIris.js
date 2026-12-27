/**
 * The iris, painted for every pixel over the kit's picture of an eye: a pupil that is wide, as
 * docents work in darkened rooms, a bold dark limbal ring, and bright streaks that run out from the
 * pupil, the more the darker the eye, so that a dark eye is not a black dot. The colours and
 * the grain are still the picture's. No two docents have the same streaks.
 */
import * as THREE from "three";
import { random_of } from "./KitHair.js";
import { REACH, STEPS } from "./KitLidShade.js";

// in the picture: the middle of each eye, the iris and the pupil
const MIDDLES = [
  [0.2908, 0.2989],
  [0.7065, 0.7038],
];
const IRIS = 0.114;
const PUPIL = 0.37; // of the iris, with its soft edge
const WIDE = (27 * Math.PI) / 180; // the iris on the ball, from the line of sight
const AT_SCALE = 1.22; // `iris.scale` for which that is so
const OPEN = [0.47, 0.57]; // the docents' pupils, of the iris
const AGE = 0.05; // by which an old pupil opens less

/** Per picture: how dark the eye is (0 to 1), two hues for its streaks, its limbal ring. */
const COLOURS = {
  brown: { dark: 1, streaks: ["#d79a52", "#a5662f"], ring: "#0a0302" },
  brownlight: { dark: 0.5, streaks: ["#efc474", "#cf8a42"], ring: "#1c0a03" },
  blue: { dark: 0.5, streaks: ["#a9d6ec", "#5a9fd0"], ring: "#030a24" },
  green: { dark: 0.5, streaks: ["#c3d886", "#79b05c"], ring: "#031607" },
  bluegreen: { dark: 0.1, streaks: ["#eafff4", "#b8f0dc"], ring: "#03161a" },
  grey: { dark: 0.1, streaks: ["#f6fbf8", "#d5e2dc"], ring: "#070c0f" },
  ice: { dark: 0.1, streaks: ["#f0fff0", "#c4ecd0"], ring: "#04150f" },
};
const OTHER = { dark: 0.3, streaks: ["#ffffff", "#dddddd"], ring: "#101010" };

/** How wide this docent's pupils are, as a share of the iris. */
export function pupil_of(id, age = 0.7) {
  const open = OPEN[0] + (OPEN[1] - OPEN[0]) * random_of(`${id} pupil`).next();
  return open - AGE * Math.min(1, Math.max(0, (age - 0.55) / 0.4));
}

/**
 * Per vertex of the eyes: where it is on the iris (x, y; 1 from the middle is the iris' edge),
 * a number of the docent's own, and the width of the pupil. `centres`: where the eyes turn;
 * `size`: of the iris, beside its gene.
 */
export function iris_places(
  { position, uv, count },
  centres,
  genome,
  id,
  size = 1,
) {
  const out = new Float32Array(count * 4),
    own = Math.floor(random_of(`${id} iris`).next() * 400),
    pupil = pupil_of(id, genome.age),
    wide = (size * WIDE * (genome["iris.scale"] ?? AT_SCALE)) / AT_SCALE,
    ways = [],
    of = [],
    sight = centres.map(() => [0, 0, 0]);
  for (let i = 0; i < count; i++) {
    const p = [0, 1, 2].map((c) => position[i * 3 + c]);
    let eye = 0,
      far = Infinity;
    centres.forEach((c, k) => {
      const d = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]);
      if (d < far) [eye, far] = [k, d];
    });
    const way = p.map((x, c) => (x - centres[eye][c]) / (far || 1));
    ways.push(way);
    of.push(eye);
    // an eye looks where the middle of its pupil is
    const off = Math.min(
      ...MIDDLES.map(([u, v]) => Math.hypot(uv[i * 2] - u, uv[i * 2 + 1] - v)),
    );
    if (way[1] < -0.5 && off < IRIS) {
      const weight = Math.exp(-((off / 0.03) ** 2));
      way.forEach((x, c) => (sight[eye][c] += x * weight));
    }
  }
  const frames = sight.map((sum) => {
    const l = Math.hypot(...sum),
      ahead = l > 1e-9 ? sum.map((x) => x / l) : [0, -1, 0],
      side = [-ahead[1], ahead[0], 0],
      n = Math.hypot(...side) || 1;
    side.forEach((x, c) => (side[c] = x / n));
    const up = [
      ahead[1] * side[2] - ahead[2] * side[1],
      ahead[2] * side[0] - ahead[0] * side[2],
      ahead[0] * side[1] - ahead[1] * side[0],
    ];
    return { ahead, side, up };
  });
  const along = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  /** Where a direction from the middle of an eye meets it, in halves of the iris. */
  const place = (v, eye) => {
    const { ahead, side, up } = frames[eye],
      x = along(v, side),
      y = along(v, up),
      l = Math.hypot(x, y),
      off = Math.atan2(l, along(v, ahead)) / wide;
    return [(x / (l || 1)) * off, (y / (l || 1)) * off];
  };
  ways.forEach((way, i) => {
    out.set([...place(way, of[i]), own + of[i] * 0.5, pupil], i * 4);
  });
  return { places: out, frames, centres, place, pupil, wide };
}

const sized = (code) =>
  code
    .replaceAll("LID_ALL", STEPS * 2)
    .replaceAll("LID_STEPS", STEPS)
    .replace("LID_REACH", REACH.toFixed(2));
const LID_SHADE = sized(`
uniform float lidUpper[LID_ALL], lidLower[LID_ALL];
float lidHeight(float heights[LID_ALL], float x, int eye) {
  float s = clamp((x / LID_REACH + 1.0) * 0.5, 0.0, 0.9999) * float(LID_STEPS - 1);
  int i = int(s) + eye * LID_STEPS;
  return mix(heights[i], heights[i + 1], s - floor(s));
}
// right under a lid the eye lies in its shade; under the upper one more, and farther. The
// lashes' line, from which it is measured, is the outside of a lid: it is seen a little lower
float lidShade(vec2 at, int eye) {
  float down = max(0.0, lidHeight(lidUpper, at.x, eye) - at.y - 0.1), up = max(0.0, at.y - lidHeight(lidLower, at.x, eye) - 0.05);
  float under = 1.0 - smoothstep(-0.18, 0.92, down), close = 1.0 - smoothstep(0.0, 0.3, down);
  return (1.0 - 0.64 * under - 0.23 * close) * (1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.32, up)));
}
`);

const PAINT = `
varying vec4 vIris;
uniform vec3 irisStreakA, irisStreakB, irisRing;
uniform float irisDark;
float irisRandom(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// uneven all round, without a seam: \`count\` steps to a turn; finer than a pixel it goes flat
float irisRound(float turn, float count, float own, float pixel) {
  float x = turn * count, i = floor(x), t = x - i;
  float a = irisRandom(vec2(mod(i, count), own)), b = irisRandom(vec2(mod(i + 1.0, count), own));
  return mix(mix(a, b, t * t * (3.0 - 2.0 * t)), 0.5, smoothstep(0.35, 1.1, count * pixel));
}
vec3 irisPicture(vec2 way, float far) {
  return texture2D(map, vec2(MIDDLE) + way * far * IRIS).rgb;
}
vec3 irisColour(vec2 at, float own, float pupil) {
  float far = length(at), w = fwidth(far);
  vec2 way = at / max(far, 1e-4);
  if (far > 1.25) return irisPicture(way, min(far, 1.75));
  float turn = atan(way.y, way.x) / 6.2831853 + 0.5, pixel = w / max(far, 0.2) / 6.2831853;
  float t = clamp((far - pupil) / (1.0 - pupil), 0.0, 1.0); // 0 at the pupil, 1 at the ring
  vec3 colour = irisPicture(way, mix(PUPIL, 0.94, t));
  // streaks, each with its own length and hue; they waver a little on their way
  float waver = turn + 0.0025 * sin(far * 17.0 + own) + 0.001 * sin(far * 39.0 + turn * 80.0);
  float broad = irisRound(waver, 29.0, own + 1.0, pixel), fine = irisRound(waver, 101.0, own + 2.0, pixel),
    finest = irisRound(waver, 223.0, own + 3.0, pixel);
  float streak = smoothstep(0.36, 0.74, 0.3 * broad + 0.45 * fine + 0.25 * finest);
  float reach = 0.42 + 0.55 * irisRound(waver, 67.0, own + 4.0, pixel);
  float along = 1.0 - smoothstep(reach - 0.45, reach + 0.05, t);
  // round the pupil the streaks run together to a bright frill
  float frill = (1.0 - smoothstep(0.02, 0.22, t)) * (0.55 + 0.45 * finest);
  vec3 bright = mix(irisStreakA, irisStreakB, irisRound(waver, 53.0, own + 5.0, pixel)) * (0.7 + 0.55 * finest);
  float much = max(streak * along, 0.45 * frill) * (0.25 + 0.5 * irisDark);
  colour = mix(colour * mix(vec3(1.0), vec3(1.0, 1.9, 1.7), max(0.0, 2.0 * irisDark - 1.0)), bright, much);
  // between the streaks the iris stays deep
  colour *= 1.0 - (0.12 + 0.2 * irisDark) * (1.0 - streak) * smoothstep(0.2, 0.5, t);
  // the limbal ring: soft inside, uneven, broadest on light eyes, a narrow haze on the white
  float edge = 0.735 + 0.05 * irisDark + 0.05 * irisRound(turn, 19.0, own + 6.0, pixel);
  float ring = smoothstep(edge - 0.06, 0.88 + 0.04 * irisDark, far);
  colour = mix(colour, irisRing, ring * 0.95);
  colour = mix(colour, irisPicture(way, max(far, 1.2)), smoothstep(1.02 - w, 1.12 + w, far));
  return mix(vec3(0.0015), colour, smoothstep(pupil - 0.012 - 0.6 * w, pupil + 0.03 + 0.6 * w, far));
}
`
  .replace("MIDDLE", MIDDLES[0].join(", "))
  .replace("IRIS;", `${IRIS};`)
  .replace("* IRIS)", `* ${IRIS})`)
  .replace("PUPIL", PUPIL);

/**
 * Lays the same shade of the lids on what lies on the balls but does not turn with them.
 * `eyes`: as `iris_places` gives them; `still`: the edges of the lids as the head sees them
 * (`lid_shade`). The place of each point is found as it is drawn, face shapes and all.
 */
export function shade_under_lids(material, { centres, frames, wide }, still) {
  const list = (key) => frames.map((f) => new THREE.Vector3(...f[key]));
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      lidUpper: { value: still.upper },
      lidLower: { value: still.lower },
      eyeCentre: { value: centres.map((c) => new THREE.Vector3(...c)) },
      eyeAhead: { value: list("ahead") },
      eyeSide: { value: list("side") },
      eyeUp: { value: list("up") },
      irisWide: { value: wide },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
uniform vec3 eyeCentre[2], eyeAhead[2], eyeSide[2], eyeUp[2];
uniform float irisWide;
varying vec3 vUnderLid;`,
      )
      .replace(
        "#include <morphtarget_vertex>",
        `#include <morphtarget_vertex>
  int eye = position.x > 0.0 ? 0 : 1;
  vec3 way = transformed - eyeCentre[eye];
  vec2 off = vec2(dot(way, eyeSide[eye]), dot(way, eyeUp[eye]));
  vUnderLid = vec3(off / max(length(off), 1e-6) * atan(length(off), dot(way, eyeAhead[eye])) / irisWide, float(eye));`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec3 vUnderLid;\n${LID_SHADE}`,
      )
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\n  float underLid = lidShade(vUnderLid.xy, int(vUnderLid.z + 0.5));\n  diffuseColor.rgb *= underLid;",
      )
      // in the shade it does not glitter either
      .replace(
        "#include <lights_fragment_end>",
        "#include <lights_fragment_end>\n  reflectedLight.directSpecular *= underLid * underLid;",
      );
  };
}

/**
 * Makes a Three.js material with a picture of eyes paint the iris; `kind`: which picture;
 * `upper`, `lower`: the edges of the lids (`lid_shade`), which may change at any time.
 */
export function paint_iris(material, kind, { upper, lower } = {}) {
  const { dark, streaks, ring } = COLOURS[kind] ?? OTHER;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      irisStreakA: { value: new THREE.Color(streaks[0]) },
      irisStreakB: { value: new THREE.Color(streaks[1]) },
      irisRing: { value: new THREE.Color(ring) },
      irisDark: { value: dark },
      lidUpper: { value: upper ?? new Float32Array(STEPS * 2).fill(9) },
      lidLower: { value: lower ?? new Float32Array(STEPS * 2).fill(-9) },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec4 iris;\nvarying vec4 vIris;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n  vIris = iris;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <map_pars_fragment>",
        `#include <map_pars_fragment>\n${LID_SHADE}${PAINT}`,
      )
      .replace(
        "#include <map_fragment>",
        `float irisOwn = floor(vIris.z * 2.0 + 0.5) * 0.5;
  diffuseColor.rgb *= irisColour(vIris.xy, irisOwn, vIris.w) * lidShade(vIris.xy, int(fract(irisOwn) * 2.0 + 0.5));`,
      );
  };
}
