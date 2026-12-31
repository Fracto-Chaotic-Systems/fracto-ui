import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  cast_marked_shadows,
  shadow_turns,
} from "../src/pages/games/InventoryShadows.js";

const mesh = (name) => Object.assign(new THREE.Mesh(), { name });

test("only marked nodes cast shadows, and everything receives them", () => {
  const renderer = { shadowMap: { enabled: false } },
    room = new THREE.Group(),
    wall = mesh("wall"),
    torch = new THREE.Group(),
    bowl = mesh("bowl");
  torch.userData.casts_shadow = true;
  torch.add(bowl);
  room.add(wall, torch);
  assert.equal(cast_marked_shadows(renderer, room), 1);
  assert.equal(renderer.shadowMap.enabled, true);
  assert.deepEqual([wall.castShadow, bowl.castShadow], [false, true]);
  assert.ok(wall.receiveShadow && bowl.receiveShadow);
});

test("a model without marks is drawn as before", () => {
  const renderer = { shadowMap: { enabled: false } },
    room = new THREE.Group().add(mesh("rock"));
  assert.equal(cast_marked_shadows(renderer, room), 0);
  assert.equal(renderer.shadowMap.enabled, false);
  assert.equal(room.children[0].receiveShadow, false);
});

test("shadows are drawn anew by turns, and all at once when asked", () => {
  const fires = new THREE.Group(),
    lights = Array.from({ length: 3 }, () => new THREE.PointLight());
  for (const light of lights) light.castShadow = true;
  fires.add(...lights, new THREE.PointLight());
  const turns = shadow_turns(fires, 2),
    asked = () => {
      const now = lights.map(({ shadow }) => shadow.needsUpdate);
      for (const { shadow } of lights) shadow.needsUpdate = false;
      return now;
    };
  assert.ok(lights.every(({ shadow }) => !shadow.autoUpdate));
  assert.deepEqual(asked(), [true, true, true]);
  turns.next();
  assert.deepEqual(asked(), [true, true, false]);
  turns.next();
  assert.deepEqual(asked(), [true, false, true]);
  turns.all();
  assert.deepEqual(asked(), [true, true, true]);
});
