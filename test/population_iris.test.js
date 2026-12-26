import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  iris_places,
  paint_iris,
  pupil_of,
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
    places = iris_places(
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
  const larger = iris_places(surface, centres, { "iris.scale": 1.34 }, "W8-D1");
  assert.ok(Math.hypot(larger[24 * 3 * 4], larger[24 * 3 * 4 + 1]) < 0.95);
});

test("pupils are wide, alike in both eyes, and a docent's own", () => {
  const [surface, centres] = eyes(),
    seen = new Set();
  for (let n = 1; n <= 40; n++) {
    const id = `W${n}-N1a`,
      places = iris_places(surface, centres, { age: 0.7 }, id);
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
    /MIDDLE|PUPIL|#include <map_fragment>/,
  );
  assert.equal(shader.uniforms.irisDark.value, 1);
});
