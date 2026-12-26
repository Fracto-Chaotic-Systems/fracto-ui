/**
 * Wrinkles of age about the eyes: fine folds along the lids, and crow's feet that branch from
 * the outer corner. Only the light and the shade of the skin show them; its form stays that of
 * the ball below (`KitLids.js`). They are worked out for every pixel, as the skin's pictures
 * are far too coarse for them, and fade where they would be finer than a pixel. They lie on
 * the unfolded skin, so they go with it when it moves.
 */
import { random_of } from "./KitHair.js";
import { smooth } from "./KitMath.js";

const AGES = [0.55, 0.95]; // of the gene `age`: none yet, all there

/** What the skin's shader needs per vertex: place beside the outer corner, distance from the
 *  lids, and (the same everywhere) a number of the docent's own plus how much age shows. */
export function wrinkle_places(
  { source, count },
  { at, near, fold },
  genome,
  id,
  total,
) {
  const out = new Float32Array(total * 4),
    folds = new Float32Array(total),
    own = Math.floor(random_of(`${id} wrinkles`).next() * 500),
    much = 0.98 * smooth(...AGES, genome.age);
  for (let i = 0; i < count; i++) {
    const s = source[i];
    out.set([at[s * 2], at[s * 2 + 1], near[s], own + much], i * 4);
    folds[i] = fold[s];
  }
  return { wrinkle: out, wrinkleFold: folds };
}

const LINES = `
varying vec4 vWrinkle;
varying float vWrinkleFold;
float wrinkleRandom(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
// how deep the skin is folded at a place, 0 to 1; w: finest detail that a pixel can hold
float wrinkleDepth(vec4 p, float own, float w) {
  float deep = 0.0;
  // crow's feet: they start beside the corner, spread, bend away from the middle, and fork
  vec2 q = vec2(p.x + 0.1, p.y - 0.03);
  if (q.x > 0.0) {
    float d = length(q), a = atan(q.y, q.x);
    for (int i = 0; i < 7; i++) {
      float n = float(i), r1 = wrinkleRandom(own + n), r2 = wrinkleRandom(own + n + 20.0),
        r3 = wrinkleRandom(own + n + 40.0);
      float fine = i < 5 ? 1.0 : 0.6;
      float way = i < 5 ? (n - 1.8) * 0.3 + (r1 - 0.5) * 0.2 : (r1 - 0.45) * 1.3;
      float start = i < 5 ? 0.17 + 0.06 * r2 : 0.34 + 0.14 * r2;
      float end = i < 5 ? 0.72 + 0.45 * r3 - 0.05 * abs(n - 2.0) : 0.62 + 0.4 * r3;
      float off = d * sin(a - way - way * 0.35 * (d - 0.2)) + 0.007 * sin(d * 24.0 + r1 * 6.0);
      float wide = 0.016 * fine;
      float line = exp(-off * off / (wide * wide + w * w)) * wide / sqrt(wide * wide + w * w);
      deep = max(deep, fine * line * smoothstep(start - 0.05, start + 0.06, d) * (1.0 - smoothstep(end - 0.28, end, d)));
    }
  }
  // folds along the lids, uneven, broken here and there, finer than the feet
  float side = (1.0 - smoothstep(-0.12, 0.05, p.x)) * smoothstep(-1.85, -1.45, p.x);
  if (side > 0.0) {
    float x = p.x * 3.0 + own, sway = 0.018 * sin(x * 1.7) + 0.009 * sin(x * 4.1 + 1.0);
    float row = (p.w + sway) / 0.085, k = floor(row), r = wrinkleRandom(own + k * 3.0 + 60.0);
    float off = (row - k - 0.35 - 0.3 * r) * 0.085, wide = 0.0085;
    float line = exp(-off * off / (wide * wide + w * w)) * wide / sqrt(wide * wide + w * w);
    float here = smoothstep(-0.5, 0.4, sin(x * (1.0 + r) + r * 20.0));
    deep = max(deep, 0.5 * side * line * (0.35 + 0.65 * here)
      * smoothstep(0.08, 0.16, p.z) * (1.0 - smoothstep(0.55, 0.95, p.z)));
  }
  return deep;
}
`;

/** Adds the wrinkles to a skin shader of Three.js. */
export function draw_wrinkles(shader) {
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      "#include <common>\nattribute vec4 wrinkle;\nattribute float wrinkleFold;\nvarying vec4 vWrinkle;\nvarying float vWrinkleFold;",
    )
    .replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\n  vWrinkle = wrinkle;\n  vWrinkleFold = wrinkleFold;",
    );
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>\n${LINES}`)
    .replace(
      "#include <color_fragment>",
      `#include <color_fragment>
  float wrinkleOwn = floor(vWrinkle.w), wrinkleMuch = vWrinkle.w - wrinkleOwn;
  vec4 wrinkleAt = vec4(vWrinkle.xyz, vWrinkleFold), wrinkleX = dFdx(wrinkleAt), wrinkleY = dFdy(wrinkleAt);
  vec2 wrinkleSlope = vec2(0.0);
  if (wrinkleMuch > 0.01 && vWrinkle.z < 1.35) {
    float w = 0.6 * max(length(wrinkleX), length(wrinkleY));
    float much = wrinkleMuch * (1.0 - smoothstep(1.0, 1.3, vWrinkle.z));
    float deep = wrinkleDepth(wrinkleAt, wrinkleOwn, w);
    wrinkleSlope = -much * vec2(
      wrinkleDepth(wrinkleAt + wrinkleX, wrinkleOwn, w) - deep,
      wrinkleDepth(wrinkleAt + wrinkleY, wrinkleOwn, w) - deep);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.56, 0.52), much * deep);
  }`,
    )
    .replace(
      "#include <normal_fragment_maps>",
      `#include <normal_fragment_maps>
  if (wrinkleSlope != vec2(0.0)) {
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
    float det = dot(sx, r1);
    vec3 grad = sign(det) * WRINKLE_DEPTH * (wrinkleSlope.x * r1 + wrinkleSlope.y * r2);
    normal = normalize(abs(det) * normal - grad);
  }`.replace("WRINKLE_DEPTH", "0.0004"),
    );
}
