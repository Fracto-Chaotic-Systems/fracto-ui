import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  EFFECT_GROUPS,
  all_effects,
  changed_effects,
  light_place,
  set_light,
} from "../src/pages/games/population/PopulationEffects.js";

const lamps = () => ({
  key: new THREE.DirectionalLight(),
  fill: new THREE.DirectionalLight(),
  rim: new THREE.DirectionalLight(),
  sky: new THREE.HemisphereLight(),
  backdrop: new THREE.Color(),
});

test("every effect has a usual value that its slider can reach", () => {
  const names = new Set();
  for (const { effects } of EFFECT_GROUPS)
    for (const { name, value, range, step } of effects) {
      assert.ok(!names.has(name));
      names.add(name);
      assert.ok(value >= range[0] && value <= range[1], name);
      const steps = (value - range[0]) / step;
      assert.ok(Math.abs(steps - Math.round(steps)) < 1e-9, name);
    }
});

test("only what is known, in range and not as usual is kept", () => {
  assert.deepEqual(
    changed_effects({
      direction: 90,
      ambient: 2.6,
      strength: 99,
      warmth: "hot",
      fog: 1,
      back: undefined,
    }),
    { direction: 90 },
  );
  assert.deepEqual(changed_effects(undefined), {});
  assert.equal(all_effects({ direction: 90 }).ambient, 2.6);
});

test("the light turns from the right to the viewer's side, and up", () => {
  const [right, front, above] = [
    light_place(0, 0),
    light_place(90, 0),
    light_place(90, 90),
  ];
  assert.ok(right[0] > 3 && Math.abs(right[2]) < 1e-9);
  assert.ok(front[2] > 3 && Math.abs(front[0]) < 1e-9);
  assert.ok(above[1] > 3 && Math.abs(above[2]) < 1e-9);
});

test("as usual the light is what it was, and back again after a change", () => {
  const all = lamps();
  set_light(all);
  assert.equal(all.key.color.getHexString(), "fff1dd");
  assert.equal(all.backdrop.getHexString(), "cfd6d8");
  assert.ok(
    all.key.position.angleTo(new THREE.Vector3(1.2, 1, 3)) < Math.PI / 360,
  );
  set_light(all, { warmth: -100, backdrop: 0, front: 0, back: 2 });
  assert.ok(all.key.color.b > all.key.color.r);
  assert.equal(all.backdrop.getHex(), 0);
  assert.deepEqual([all.fill.intensity, all.rim.intensity], [0, 2]);
  set_light(all, {});
  assert.equal(all.backdrop.getHexString(), "cfd6d8");
});
