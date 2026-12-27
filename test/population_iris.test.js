import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  set_irises,
  turn_eyes,
} from "../src/pages/games/population/KitEyes.js";
import {
  STEPS,
  heights,
  lid_shade,
} from "../src/pages/games/population/KitLidShade.js";
import {
  iris_places,
  paint_iris,
  pupil_of,
  shade_under_lids,
} from "../src/pages/games/population/KitIris.js";

/** Two balls of 30 mm, the picture laid on each as the kit does; both look 4 degrees outward. */
function eyes() {
  const position = [],
    uv = [],
    centres = [
      [0.05, 0, 1],
      [-0.05, 0, 1],
    ],
    middles = [
      [0.2908, 0.2989],
      [0.7065, 0.7038],
    ],
    looks = [0.07, -0.07];
  centres.forEach((c, eye) => {
    for (let ring = 0; ring <= 10; ring++)
      for (let k = 0; k < 24; k++) {
        const a = (ring * 9 * Math.PI) / 180,
          b = (k * Math.PI) / 12,
          x = Math.sin(a) * Math.cos(b),
          y = -Math.cos(a),
          t = looks[eye];
        position.push(
          c[0] + 0.03 * (x * Math.cos(t) - y * Math.sin(t)),
          c[1] + 0.03 * (x * Math.sin(t) + y * Math.cos(t)),
          c[2] + 0.03 * Math.sin(a) * Math.sin(b),
        );
        const far = (0.114 * ring * 9) / 27;
        uv.push(
          middles[eye][0] + far * Math.cos(b),
          middles[eye][1] + far * Math.sin(b),
        );
      }
  });
  return [{ position, uv, count: position.length / 3 }, centres];
}

test("the iris is a circle about the point an eye looks at", () => {
  const [surface, centres] = eyes(),
    { places } = iris_places(
      surface,
      centres,
      { "iris.scale": 1.22, age: 0.6 },
      "W8-D1",
    );
  for (let i = 0; i < surface.count; i++) {
    const ring = Math.floor((i % (11 * 24)) / 24);
    assert.ok(
      Math.abs(Math.hypot(places[i * 4], places[i * 4 + 1]) - ring / 3) < 0.02,
    );
  }
  const { places: larger } = iris_places(
    surface,
    centres,
    { "iris.scale": 1.34 },
    "W8-D1",
  );
  assert.ok(Math.hypot(larger[24 * 3 * 4], larger[24 * 3 * 4 + 1]) < 0.95);
});

test("pupils are wide, alike in both eyes, and a docent's own", () => {
  const [surface, centres] = eyes(),
    seen = new Set();
  for (let n = 1; n <= 40; n++) {
    const id = `W${n}-N1a`,
      { places } = iris_places(surface, centres, { age: 0.7 }, id);
    assert.equal(places[3], places.at(-1));
    assert.ok(places[3] > 0.4 && places[3] < 0.6);
    assert.notEqual(places[2], places.at(-2), "the streaks differ");
    seen.add(places[3]);
  }
  assert.equal(seen.size, 40);
  assert.ok(pupil_of("W4-I1", 0.95) < pupil_of("W4-I1", 0.55));
});

test("the painting fits the shader of this version of Three.js", () => {
  const material = new THREE.MeshPhysicalMaterial(),
    { vertexShader, fragmentShader } = THREE.ShaderLib.physical,
    shader = { vertexShader, fragmentShader, uniforms: {} };
  paint_iris(material, "brown");
  material.onBeforeCompile(shader);
  assert.match(shader.vertexShader, /vIris = iris;/);
  assert.match(shader.fragmentShader, /irisColour\(vIris\.xy/);
  assert.doesNotMatch(
    shader.fragmentShader,
    /MIDDLE|PUPIL|LID_|#include <map_fragment>/,
  );
  assert.equal(shader.uniforms.irisDark.value, 1);
});

/** Two eyes with a level upper lid 20 degrees up, that a blink takes to 10 degrees below. */
function lidded() {
  const [surface, centres] = eyes(),
    iris = iris_places(surface, centres, { "iris.scale": 1.22 }, "W8-D1"),
    rest = [],
    blink = [],
    lines = { upper_l: [], lower_l: [], upper_r: [], lower_r: [] };
  const at = (c, out, up) => {
    const [a, b] = [out, up].map((d) => (d * Math.PI) / 180);
    return [
      c[0] + 0.03 * Math.sin(a) * Math.cos(b),
      c[1] - 0.03 * Math.cos(a) * Math.cos(b),
      c[2] + 0.03 * Math.sin(b),
    ];
  };
  ["l", "r"].forEach((side, eye) => {
    for (const [lid, up, shut] of [
      ["upper", 20, -10],
      ["lower", -20, -20],
    ])
      for (let out = -40; out <= 40; out += 10) {
        const p = at(centres[eye], out, up),
          q = at(centres[eye], out, shut);
        lines[`${lid}_${side}`].push(rest.length / 3);
        rest.push(...p);
        blink.push(...q.map((x, c) => x - p[c]));
      }
  });
  const none = [0, 0, 0, 1],
    skin = new THREE.Mesh(new THREE.BufferGeometry());
  skin.geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(Float32Array.from(rest), 3),
  );
  skin.geometry.morphAttributes.position = [
    new THREE.BufferAttribute(Float32Array.from(blink), 3),
  ];
  skin.morphTargetInfluences = [0];
  const shade = lid_shade(
    { lash_lines: lines, joint: { head: 0, eye_l: 1, eye_r: 2 } },
    { rest: [none, none, none] },
    skin,
    Array.from({ length: rest.length / 3 }, (_, i) => i),
    iris,
  );
  return { shade, skin, none };
}
const MIDDLE = (STEPS - 1) / 2;

test("the lids' shade goes down with a blink and up again", () => {
  const { shade, skin, none } = lidded(),
    height = (by) => {
      skin.morphTargetInfluences[0] = by;
      shade.follow({ q: [none, none, none] });
      return [shade.upper[MIDDLE], shade.upper[STEPS + MIDDLE]];
    };
  const open = height(0),
    half = height(0.5),
    shut = height(1);
  for (const eye of [0, 1]) {
    assert.ok(Math.abs(open[eye] - 20 / 27) < 0.03);
    assert.ok(Math.abs(shut[eye] + 10 / 27) < 0.03);
    assert.ok(half[eye] < open[eye] && half[eye] > shut[eye]);
  }
  assert.deepEqual(height(0), open);
  assert.ok(shade.lower[MIDDLE] < -0.6);
});

test("the shade stays with the lid when the eye turns under it, or the head turns", () => {
  const { shade, none } = lidded(),
    turned = (degrees) => {
      const a = (degrees * Math.PI) / 360;
      return [Math.sin(a), 0, 0, Math.cos(a)];
    };
  shade.follow({ q: [none, turned(10), none] }); // the left eye looks down by 10 degrees
  assert.ok(Math.abs(shade.upper[MIDDLE] - 30 / 27) < 0.03);
  assert.ok(Math.abs(shade.upper[STEPS + MIDDLE] - 20 / 27) < 0.03);
  shade.follow({ q: [turned(25), turned(25), turned(25)] });
  assert.ok(Math.abs(shade.upper[MIDDLE] - 20 / 27) < 0.03);
});

test("a lid's edge is level beyond its corners", () => {
  const out = new Float32Array(STEPS);
  heights(
    [
      [-1, 0],
      [0, 0.6],
      [1.2, 0.5], // bulges past the corner
      [1, 0.2],
    ],
    out,
    0,
  );
  assert.equal(out[0], 0);
  assert.ok(Math.abs(out.at(-1) - 0.2) < 1e-6);
  assert.ok(out[MIDDLE] > 0.45 && out[MIDDLE] < 0.6);
  for (let i = 1; i < STEPS; i++)
    assert.ok(Math.abs(out[i] - out[i - 1]) < 0.2, "no step");
});

test("a little white shows under an iris, and the pupil stays free", () => {
  for (const [lower, upper, pupil] of [
    [-0.82, 0.68, 0.52],
    [-0.74, 0.62, 0.5],
    [-0.99, 0.89, 0.56],
  ]) {
    const { size, lifts } = set_irises([{ lower, upper }], pupil);
    assert.ok(size <= 1 && size > 0.85);
    assert.ok(lifts[0] > 0);
    assert.ok(lifts[0] - size > lower + 0.05, "white under it");
    assert.ok(lifts[0] + pupil * size < upper + 0.08, "not under the lid");
  }
  // one size for both eyes, though the lids differ
  const both = set_irises(
    [
      { lower: -0.9, upper: 0.8 },
      { lower: -0.75, upper: 0.6 },
    ],
    0.5,
  );
  assert.equal(both.lifts.length, 2);
  assert.ok(both.size < 1);
});

test("an eye turns up about its middle", () => {
  const surface = {
      position: new Float32Array([0.05, -0.03, 0]),
      normal: new Float32Array([0, -1, 0]),
    },
    frame = { ahead: [0, -1, 0], side: [1, 0, 0], up: [0, 0, 1] };
  turn_eyes(surface, [[0.05, 0, 0]], [frame], [Math.PI / 6]);
  const [x, y, z] = surface.position;
  assert.ok(Math.abs(x - 0.05) < 1e-7);
  assert.ok(Math.abs(z - 0.015) < 1e-6 && y < 0);
  assert.ok(surface.normal[2] > 0.49);
});

test("what lies on the balls gets the lids' shade, in the head's terms", () => {
  const material = {},
    still = { upper: new Float32Array(2), lower: new Float32Array(2) },
    frame = { ahead: [0, -1, 0], side: [1, 0, 0], up: [0, 0, 1] };
  shade_under_lids(
    material,
    {
      centres: [
        [0.05, 0, 0],
        [-0.05, 0, 0],
      ],
      frames: [frame, frame],
      wide: 0.47,
    },
    still,
  );
  const shader = {
    uniforms: {},
    vertexShader: "#include <common>\n#include <morphtarget_vertex>",
    fragmentShader:
      "#include <common>\n#include <color_fragment>\n#include <lights_fragment_end>",
  };
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.lidUpper.value, still.upper); // the live list
  assert.equal(shader.uniforms.irisWide.value, 0.47);
  assert.equal(shader.uniforms.eyeCentre.value[1].x, -0.05);
  assert.match(shader.vertexShader, /morphtarget_vertex>[^]*vUnderLid =/);
  assert.match(shader.fragmentShader, /diffuseColor.rgb \*= underLid/);
  assert.doesNotMatch(shader.fragmentShader, /LID_/);
});
