/**
 * How the swatch takes the light: as a satin ribbon does. Satin's threads float along its
 * length, so it throws the light back in bands across it: a wide soft one in its own full
 * colour with a narrow one in it that is nearly white, and between the bands it goes deep and
 * dark. Every bend moves them. (Threads as cylinders: Kajiya and Kay 1989, Irawan and Marschner
 * 2012, Sadeghi and others 2013; here two lobes of the kind of Ward 1992 stand for them.)
 */
/** For the vertex shader, once `tangent` and `strandN` are known. */
export const SATIN_VERTEX = `
  vSilkAlong = normalize(normalMatrix * tangent);
  vSilkOut = normalize(normalMatrix * strandN);`;

export const SATIN_VARYING = `
varying vec3 vSilkAlong, vSilkOut;
`;

/** `silk(...)`: light toward the eye. Needs vSwatch, swatchColour, swatchLight, silkSeed. */
export const SATIN = `
${SATIN_VARYING}
uniform float silkSeed;
// one lamp on the threads: x the wide lobe, y the narrow one, z plain light
vec3 silk_lamp(vec3 L, vec3 V, vec3 T, vec3 B, vec3 N) {
  vec3 H = normalize(L + V);
  float front = dot(N, L), h = max(dot(H, N), 0.05), t = dot(H, T) / h, b = dot(H, B) / h;
  float seen = smoothstep(-0.15, 0.35, front);
  return vec3(exp(-(t * t / 0.075 + b * b / 0.9)), exp(-(t * t / 0.009 + b * b / 0.35)), max(front, 0.0)) * vec3(seen, seen, 1.0);
}
vec3 silk(vec3 eye) {
  float u = vSwatch.y;
  // a ribbon is never quite flat: slow folds along it, that drift while it lives
  float fold = sin(6.2832 * (1.55 * u + silkSeed) + 0.35 * sin(swatchLight.z * 0.7))
    + 0.55 * sin(6.2832 * (3.7 * u + silkSeed * 2.7) - 0.4 * sin(swatchLight.z * 0.45 + 1.0));
  vec3 V = normalize(eye), T = normalize(vSilkAlong), N = normalize(vSilkOut);
  N = normalize(N - T * dot(N, T));
  if (dot(N, V) < 0.0) N = -N;
  float grain = vSwatch.z - 0.5; // single threads
  N = normalize(N + T * (0.34 * fold + 0.035 * grain));
  T = normalize(T - N * dot(T, N));
  vec3 B = cross(N, T);
  vec3 wide = vec3(0.0), narrow = vec3(0.0), plain = vec3(0.0), s;
#if NUM_DIR_LIGHTS > 0
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
    s = silk_lamp(directionalLights[i].direction, V, T, B, N);
    wide += s.x * directionalLights[i].color; narrow += s.y * directionalLights[i].color; plain += s.z * directionalLights[i].color;
  }
#endif
#if NUM_POINT_LIGHTS > 0
  for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
    vec3 to = pointLights[i].position + eye;
    vec3 c = pointLights[i].color * getDistanceAttenuation(length(to), pointLights[i].distance, pointLights[i].decay);
    s = silk_lamp(normalize(to), V, T, B, N);
    wide += s.x * c; narrow += s.y * c; plain += s.z * c;
  }
#endif
  vec3 round = ambientLightColor;
#if NUM_HEMI_LIGHTS > 0
  for (int i = 0; i < NUM_HEMI_LIGHTS; i++) {
    // the light of a room comes from above: the threads mirror its ceiling and its floor
    vec3 up = hemisphereLights[i].direction, R = reflect(-V, N);
    float sky = dot(R, up);
    round += mix(hemisphereLights[i].groundColor * 0.35, hemisphereLights[i].skyColor, smoothstep(-0.5, 0.9, sky)) * 0.5;
    wide += hemisphereLights[i].skyColor * 0.30 * exp(-pow((sky - 0.62) / 0.24, 2.0));
    narrow += hemisphereLights[i].skyColor * 0.16 * exp(-pow((sky - 0.62) / 0.085, 2.0));
  }
#endif
  vec3 full = swatchColour, deep = full * full * 0.5 + full * 0.05;
  return deep * (0.13 * round + 0.16 * plain) + full * 0.85 * wide + mix(full, vec3(1.0), 0.72) * 0.75 * narrow;
}
`;
