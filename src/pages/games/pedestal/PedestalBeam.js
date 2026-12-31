/**
 * The beam of light over a pedestal of the torch rooms: one definition for all of them. As focused as
 * a laser, but extremely dim, it is as wide as the white of the deck and carries the deck's pattern all
 * the way up: where steel is let into the white, nothing shines, so the rings, landing marks and rivets
 * rise through the beam as dark shapes, until it is lost in the dark.
 *
 * Nothing of that is drawn as triangles. Seen from anywhere, a point of the beam is as bright as the
 * line of sight is long inside the light. Since the pattern is the same at every height, that length
 * depends only on how the line crosses the pattern seen from above, and is looked up in a table
 * (`beam_table`), made once from the model of the pedestal itself.
 */
import * as THREE from "three";
import { PEDESTAL_HEIGHT } from "./Pedestal.js";

export const BEAM = {
  height: 10.5, // metres, up into the dark, which is complete at 10
  fades_from: 5,
  strength: 0.012, // through the whole width of it
  dark: 2.5, // what each stretch over steel takes away, to what one over white gives; 0: only no light
  longest: 2.5, // steep views look along it: at most so many times as bright
};
const COLOUR = 0xf2f6ff;
const WHITE_PARTS = ["white metal", "light"], // materials of the model
  STEEL = "steel";

/** Marks the squares of a grid (`size` a side, `reach` metres from the middle) covered by triangles. */
function cover(grid, size, reach, { attributes: { position }, index }, above) {
  const cell = (2 * reach) / size,
    count = index?.count ?? position.count,
    corner = (i) => {
      const k = index ? index.getX(i) : i;
      return [position.getX(k), position.getZ(k), position.getY(k)];
    };
  for (let t = 0; t < count; t += 3) {
    const [a, b, c] = [corner(t), corner(t + 1), corner(t + 2)];
    if (Math.min(a[2], b[2], c[2]) < above) continue;
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-12) continue;
    const range = (k) => [
      Math.max(
        0,
        Math.floor((Math.min(a[k], b[k], c[k]) + reach) / cell - 0.5),
      ),
      Math.min(
        size - 1,
        Math.ceil((Math.max(a[k], b[k], c[k]) + reach) / cell - 0.5),
      ),
    ];
    const [left, right] = range(0),
      [near, far] = range(1);
    for (let j = near; j <= far; j++)
      for (let i = left; i <= right; i++) {
        const x = (i + 0.5) * cell - reach,
          z = (j + 0.5) * cell - reach,
          u = ((x - a[0]) * (c[1] - a[1]) - (z - a[1]) * (c[0] - a[0])) / area,
          v = ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) / area;
        if (u >= 0 && v >= 0 && u + v <= 1) grid[j * size + i] = 1;
      }
  }
}

/** The pattern of the deck from above: { radius, size, shines }, 1 where white is, 0 where steel is. */
export function deck_pattern(parts, size = 512) {
  const deck = parts.filter(({ material }) =>
      WHITE_PARTS.includes(material.name),
    ),
    steel = parts.filter(({ material }) => material.name === STEEL);
  let radius = 0;
  for (const { geometry } of deck) {
    const { position } = geometry.attributes;
    for (let i = 0; i < position.count; i++)
      radius = Math.max(radius, Math.hypot(position.getX(i), position.getZ(i)));
  }
  const white = new Uint8Array(size * size),
    dark = new Uint8Array(size * size);
  // The deck lies at its height, the steel in it a little proud.
  for (const { geometry } of deck)
    cover(white, size, radius, geometry, PEDESTAL_HEIGHT - 1e-4);
  for (const { geometry } of steel)
    cover(dark, size, radius, geometry, PEDESTAL_HEIGHT - 1e-4);
  return { radius, size, shines: white.map((is, i) => (dark[i] ? 0 : is)) };
}

/**
 * How much light lies on a line across the pattern, up to each point of it: numbers from 0 to 255 for
 * the whole width, by how far the line passes from the middle, its direction and the place on it. The
 * pattern repeats every quarter turn, so directions go through 90 degrees.
 */
export function beam_table(
  { size, shines },
  { offsets = 192, turns = 96, places = 48, steps = 188 } = {},
) {
  const data = new Uint8Array(offsets * turns * places),
    each = steps / (places - 1); // steps between two places
  for (let j = 0; j < turns; j++) {
    const angle = (((j + 0.5) / turns) * Math.PI) / 2,
      [c, s] = [Math.cos(angle), Math.sin(angle)];
    for (let i = 0; i < offsets; i++) {
      const off = (2 * i) / (offsets - 1) - 1;
      let sum = 0;
      for (let k = 0; k <= steps; k++) {
        if (k % each === 0)
          data[((k / each) * turns + j) * offsets + i] = Math.round(
            (255 * sum) / steps,
          );
        const along = (2 * (k + 0.5)) / steps - 1,
          x = ((-s * off + c * along + 1) / 2) * size,
          z = ((c * off + s * along + 1) / 2) * size;
        if (x >= 0 && z >= 0 && x < size && z < size)
          sum += shines[Math.floor(z) * size + Math.floor(x)];
      }
    }
  }
  return { data, offsets, turns, places };
}

const VERTEX = /* glsl */ `
  varying vec3 vPlace;
  varying vec3 vEye; // as the pedestal sees it
  void main() {
    vPlace = position;
    vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const FRAGMENT = /* glsl */ `
  precision highp sampler3D;
  uniform sampler3D uTable;
  uniform vec3 uTexels, uColor;
  uniform float uRadius, uDeck, uTop, uFadesFrom, uStrength, uDark, uLongest;
  varying vec3 vPlace, vEye;

  float light_to(float off, float turn, float along) {
    vec2 at = (clamp(vec2(off, along), -1.0, 1.0) * 0.5 + 0.5) * (uTexels.xz - 1.0) + 0.5;
    return texture(uTable, vec3(at.x / uTexels.x, turn, at.y / uTexels.z)).r;
  }

  void main() {
    // From outside one looks at its near side, from inside at the far one: once in any case.
    bool inside = length(vEye.xz) < uRadius && vEye.y > uDeck && vEye.y < uTop;
    if (gl_FrontFacing == inside) discard;
    vec3 way = vPlace - vEye;
    float flat_way = max(length(way.xz), 1e-5);
    vec2 ahead = way.xz / flat_way;
    // The line of sight from above: how far it passes from the middle, and where it is in the beam.
    float off = dot(vEye.xz, vec2(-ahead.y, ahead.x)) / uRadius,
      start = dot(vEye.xz, ahead) / uRadius, // of the eye, on that line
      half_way = sqrt(max(1.0 - off * off, 0.0)),
      rise = way.y / flat_way * uRadius;
    float from = max(-half_way, start), to = half_way;
    // It ends at the deck and at the top.
    if (abs(rise) > 1e-6) {
      float low = start + (uDeck - vEye.y) / rise, high = start + (uTop - vEye.y) / rise;
      from = max(from, min(low, high));
      to = min(to, max(low, high));
    }
    if (to <= from) discard;
    float turn = atan(ahead.y, ahead.x) / 1.5707963;
    // Far away its fine lines are finer than a pixel: the mean of three.
    float beside = min(fwidth(off), 0.2) / 3.0, light = 0.0;
    for (int i = -1; i <= 1; i++) {
      float o = off + float(i) * beside;
      light += light_to(o, turn, to) - light_to(o, turn, from);
    }
    // Without light alone the pattern would hardly be seen among the white around it.
    light -= uDark * max(1.5 * (to - from) - light, 0.0);
    light *= min(length(way) / flat_way, uLongest) / 3.0;
    float height = vEye.y + rise * ((from + to) * 0.5 - start);
    light *= 1.0 - smoothstep(uFadesFrom, uTop, height);
    gl_FragColor = vec4(uColor * uStrength * max(light, 0.0), 1.0);
    #include <colorspace_fragment>
  }
`;

/**
 * `parts`: the meshes of one pedestal. Returns a function that makes a beam to add to a pedestal; its
 * `userData.level`, 0 to 1, is how much of it there is.
 */
export function define_beam(parts) {
  const pattern = deck_pattern(parts),
    { data, offsets, turns, places } = beam_table(pattern),
    table = new THREE.Data3DTexture(data, offsets, turns, places),
    { radius } = pattern;
  table.format = THREE.RedFormat;
  table.minFilter = table.magFilter = THREE.LinearFilter;
  table.wrapT = THREE.RepeatWrapping;
  table.unpackAlignment = 1;
  table.needsUpdate = true;
  const hull = new THREE.CylinderGeometry(
      radius,
      radius,
      BEAM.height,
      48,
    ).translate(0, PEDESTAL_HEIGHT + BEAM.height / 2, 0),
    material = new THREE.ShaderMaterial({
      uniforms: {
        uTable: { value: table },
        uTexels: { value: new THREE.Vector3(offsets, turns, places) },
        uColor: { value: new THREE.Color(COLOUR) },
        uRadius: { value: radius },
        uDeck: { value: PEDESTAL_HEIGHT },
        uTop: { value: PEDESTAL_HEIGHT + BEAM.height },
        uFadesFrom: { value: BEAM.fades_from },
        uStrength: { value: BEAM.strength },
        uDark: { value: BEAM.dark },
        uLongest: { value: BEAM.longest },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      toneMapped: false,
    });
  material.addEventListener("dispose", () => table.dispose());
  return () => {
    const beam = new THREE.Mesh(hull, material);
    beam.name = "beam";
    beam.raycast = () => {};
    beam.userData.inventory_effect = true;
    beam.userData.level = 1;
    // One material for all: each has its own strength just as it is drawn.
    beam.onBeforeRender = () => {
      material.uniforms.uStrength.value = BEAM.strength * beam.userData.level;
      material.uniformsNeedUpdate = true;
    };
    return beam;
  };
}
