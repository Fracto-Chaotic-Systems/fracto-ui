/**
 * The outline of one figure, hair and all, with a faint haze of light in it, to show that it can be chosen. The figure is drawn
 * once more, white on black, into a picture of its own (`draw`), and from the edge of that the outline is made, in a single
 * triangle over the scene (`overlay`). So it follows every movement and has the same width near and far.
 */
import * as THREE from "three";

const WIDE = 2.4; // pixels of the page
const SOFT = 11; // to where the light of the outline reaches
const FADE = 0.16; // seconds, if nothing else is said
const INSIDE = ["eyes", "teeth", "tongue", "mouth", "caruncles"]; // never at the edge
const FINE = ["strands", "lashes", "eyebrows"]; // hairs too fine for an outline

const VERTEX = `
varying vec2 vAt;
void main() {
  vAt = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;
const FRAGMENT = `
uniform sampler2D figure;
uniform vec2 size; // of the page's picture, in pixels
uniform vec3 colour;
uniform float seen, seconds;
varying vec2 vAt;
float inside(vec2 by) { return texture2D(figure, vAt + by / size).r; }
float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloud(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dice(i), dice(i + vec2(1.0, 0.0)), f.x),
    mix(dice(i + vec2(0.0, 1.0)), dice(i + 1.0), f.x), f.y);
}
void main() {
  float here = inside(vec2(0.0)), near = 0.0, soft = 0.0;
  for (int i = 0; i < 16; i++) {
    float a = float(i) * 0.392699;
    vec2 way = vec2(cos(a), sin(a));
    near = max(near, inside(way * ${WIDE.toFixed(1)}));
    soft += inside(way * ${SOFT.toFixed(1)}) + inside(way * ${(SOFT / 2).toFixed(1)});
  }
  soft /= 32.0;
  if (max(near, max(here, soft)) < 0.01) discard;
  float line = near * (1.0 - here);
  vec2 p = vAt * size / 46.0;
  float haze = 0.6 * cloud(p + vec2(0.2, -0.5) * seconds) + 0.4 * cloud(p * 2.3 - vec2(0.3, 0.6) * seconds);
  float within = here * (0.03 + 0.14 * haze + 0.24 * (1.0 - soft));
  float without = (1.0 - here) * soft * 0.45;
  float much = max(line, within + without);
  gl_FragColor = vec4(mix(colour, vec3(1.0), 0.3 * line), much * seen);
  #include <colorspace_fragment>
}`;

/** `still`: the haze does not drift. */
export function create_figure_glow(renderer, { still = false } = {}) {
  const picture = new THREE.WebGLRenderTarget(1, 1, { samples: 4 }),
    white = new THREE.MeshBasicMaterial({
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    }),
    uniforms = {
      figure: { value: picture.texture },
      size: { value: new THREE.Vector2(1, 1) },
      colour: { value: new THREE.Color() },
      seen: { value: 0 },
      seconds: { value: 0 },
    },
    triangle = new THREE.BufferGeometry();
  triangle.setAttribute(
    "position",
    new THREE.BufferAttribute(
      new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]),
      3,
    ),
  );
  const overlay = new THREE.Mesh(
    triangle,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  overlay.name = "figure glow";
  overlay.frustumCulled = false;
  overlay.renderOrder = 8; // under the arrows (torchroom/RoomArrows.js)
  overlay.visible = false;
  let lit = null, // the id of the figure
    clear = new THREE.Color();

  /** What a part of the figure is drawn with here; null: not at all. */
  function plain({ name, isMesh, material, userData }) {
    if (!isMesh || INSIDE.includes(name) || FINE.includes(name)) return null;
    if (userData.silhouette) return userData.silhouette;
    return material.isShaderMaterial || material.transparent ? null : white;
  }
  function draw(figure, camera) {
    const was = [],
      target = renderer.getRenderTarget(),
      alpha = renderer.getClearAlpha();
    figure.traverse((part) => {
      if (!part.isMesh && !part.isPoints && !part.isLine && !part.isSprite)
        return;
      was.push([part, part.material, part.layers.mask]);
      const material = plain(part);
      if (material) part.material = material;
      else part.layers.mask = 0;
    });
    renderer.getClearColor(clear);
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(picture);
    try {
      renderer.render(figure, camera);
    } finally {
      renderer.setRenderTarget(target);
      renderer.setClearColor(clear, alpha);
      for (const [part, material, mask] of was) {
        part.material = material;
        part.layers.mask = mask;
      }
    }
  }

  return {
    overlay,
    /**
     * Before the scene is drawn. `figure`: { id, root, colour } to be lit, or null; `find(id)`: the same for one whose light goes
     * out. `width`, `height`: of the picture on the page; `fade`: seconds to come or go.
     */
    update(delta, camera, { figure, find, width, height, fade = FADE }) {
      const { seen } = uniforms;
      if (figure && figure.id !== lit) {
        lit = figure.id;
        seen.value = 0;
      }
      seen.value = THREE.MathUtils.clamp(
        seen.value + ((figure ? 1 : -1) * delta) / fade,
        0,
        1,
      );
      const now = figure ?? (seen.value > 0 && lit !== null ? find(lit) : null);
      overlay.visible = !!now && seen.value > 0;
      if (!now) lit = null;
      if (!overlay.visible) return;
      if (!still) uniforms.seconds.value += delta;
      uniforms.size.value.set(width, height);
      uniforms.colour.value.copy(now.colour);
      if (picture.width !== width || picture.height !== height)
        picture.setSize(width, height);
      draw(now.root, camera);
    },
    dispose() {
      picture.dispose();
      white.dispose();
      triangle.dispose();
      overlay.material.dispose();
      overlay.removeFromParent();
    },
  };
}
