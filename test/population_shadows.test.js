import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  REACH,
  RODS,
  create_stage_shadows,
  floor_light,
  rods_of,
} from "../src/pages/games/population/StageShadows.js";

const names = [
    ...new Set(
      RODS.flat()
        .flatMap((e) => [e.joint, e.to])
        .filter(Boolean),
    ),
  ],
  joint = Object.fromEntries(names.map((name, i) => [name, i]));
/** Joints here and there, each turned its own way. */
const body = {
  head: names.map((name, i) => [
    (name.endsWith("_r") ? -1 : 1) * (0.05 + i * 0.01),
    -0.02 * i,
    0.05 * i,
  ]),
  rest: names.map((_, i) =>
    new THREE.Quaternion()
      .setFromEuler(new THREE.Euler(i, 2 * i, 0.3 * i))
      .toArray(),
  ),
};
/** Bones at rest, stood up as a docent is, moved. */
const bones_at = (x, y, z) => {
  const root = new THREE.Matrix4()
    .makeTranslation(x, y, z)
    .multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
  return names.map((_, i) => ({
    matrixWorld: root
      .clone()
      .multiply(
        new THREE.Matrix4().compose(
          new THREE.Vector3(...body.head[i]),
          new THREE.Quaternion(...body.rest[i]),
          new THREE.Vector3(1, 1, 1),
        ),
      ),
  }));
};
const uniforms = (shadow) => shadow.root.children[0].material.uniforms;

test("the soles are at the floor when a docent stands, whatever its size", () => {
  for (const height of [1.1, 1.29, 1.45]) {
    const rods = rods_of(joint, body, height),
      shadow = create_stage_shadows().create(rods);
    assert.equal(rods.thick.length, RODS.length);
    shadow.follow(bones_at(1, 0, 2));
    const [heel, toe] = uniforms(shadow).rods.value;
    assert.ok(Math.abs(heel.y - (0.027 * height) / 1.29) < 1e-6);
    assert.ok(heel.y - heel.w < 0.002 && toe.y - heel.w < 0.002);
  }
});

test("the shadow goes along with the feet, and up a jump they leave it", () => {
  const shadow = create_stage_shadows().create(rods_of(joint, body, 1.29)),
    [floor] = shadow.root.children;
  shadow.stand({ x: 0, y: 0.2, z: 0 }, { level: 0.207, deck: 0.3, edge: null });
  shadow.follow(bones_at(0, 0.3, 0));
  const { x, y, z } = floor.position,
    low = uniforms(shadow).rods.value[0].y;
  shadow.follow(bones_at(0, 0.6, 0.5));
  assert.ok(Math.abs(floor.position.z - z - 0.5) < 1e-6);
  assert.deepEqual([floor.position.x, floor.position.y], [x, y]);
  assert.ok(Math.abs(uniforms(shadow).rods.value[0].y - low - 0.3) < 1e-6);
  assert.equal(floor.scale.x, REACH);
});

test("the strongest lamps cast shadows, one from below none", () => {
  const lamp = (x, y, z, intensity) => {
    const made = new THREE.DirectionalLight(0xffffff, intensity);
    made.position.set(x, y, z);
    return made;
  };
  const { ambient, lamps } = floor_light({
    sky: { intensity: 2 },
    lamps: [lamp(0, -1, 1, 9), lamp(0, 3, 0, 2), lamp(4, 3, 0, 1)],
  });
  assert.ok(lamps[0].share > lamps[1].share && lamps[1].share > 0);
  assert.ok(lamps[0].ahead.y > 0.99);
  const all = ambient + lamps[0].share + lamps[1].share;
  assert.ok(Math.abs(all - 1) < 1e-9);
  const dark = floor_light({ sky: { intensity: 0 }, lamps: [] });
  assert.deepEqual(dark, { ambient: 1, lamps: [] });
});
