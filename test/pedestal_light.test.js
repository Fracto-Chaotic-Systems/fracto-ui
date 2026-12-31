import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  BEAM,
  beam_table,
  deck_pattern,
} from "../src/pages/games/pedestal/PedestalBeam.js";
import {
  light_pedestals,
  spill_at,
} from "../src/pages/games/pedestal/PedestalLight.js";

test("light grows weaker with the square of the distance and says where it comes from", () => {
  const near = [...spill_at([0, 0, 0], [[0, 1, 0]])],
    far = [...spill_at([0, 0, 0], [[2, 0, 0]])];
  assert.deepEqual(near, [0, 1, 0, 1]);
  assert.deepEqual(far, [0.25, 0, 0, 0.25]);
  // Between two lamps it comes from neither side, but it is there.
  const between = [
    ...spill_at(
      [0, 0, 0],
      [
        [1, 0, 0],
        [-1, 0, 0],
      ],
    ),
  ];
  assert.deepEqual(between, [0, 0, 0, 2]);
});

/** A deck of 0.2 m with a steel ring from 0.1 to 0.12 m and a bar to the +Z side, at 0.1 m. */
const deck_parts = () => {
  const part = (material, geometry) => {
    geometry.rotateX(-Math.PI / 2).translate(0, 0.1, 0);
    return new THREE.Mesh(
      geometry,
      Object.assign(new THREE.MeshStandardMaterial(), { name: material }),
    );
  };
  return [
    part("white metal", new THREE.CircleGeometry(0.2, 128)),
    part("steel", new THREE.RingGeometry(0.1, 0.12, 128)),
  ];
};

test("the pattern of the beam is that of the deck: white shines, steel does not", () => {
  const { radius, size, shines } = deck_pattern(deck_parts(), 200),
    at = (x, z) =>
      shines[
        Math.floor(((z / radius + 1) / 2) * size) * size +
          Math.floor(((x / radius + 1) / 2) * size)
      ];
  assert.ok(Math.abs(radius - 0.2) < 1e-6);
  assert.deepEqual(
    [at(0, 0), at(0.09, 0), at(0.11, 0), at(0, -0.11), at(0.15, 0)],
    [1, 1, 0, 0, 1],
  );
  assert.equal(at(0.17, 0.17), 0, "nothing beside the deck");
});

test("the table holds the light on every line of sight, up to every point of it", () => {
  const { data, offsets, turns, places } = beam_table(
      deck_pattern(deck_parts(), 400),
    ),
    all = (off, turn, along) =>
      data[(along * turns + turn) * offsets + off] / 255,
    middle = Math.round((offsets - 1) / 2);
  for (const turn of [0, 40, turns - 1]) {
    // Through the middle: the whole width but twice the ring of 0.02 m.
    assert.ok(Math.abs(all(middle, turn, places - 1) - 0.9) < 0.02);
    // Beside the ring, only the end of the deck: 0.15 m from the middle.
    const beside = Math.round(((0.75 + 1) / 2) * (offsets - 1));
    assert.ok(
      Math.abs(all(beside, turn, places - 1) - Math.sqrt(1 - 0.75 ** 2)) < 0.02,
    );
    for (let k = 1; k < places; k++)
      assert.ok(all(middle, turn, k) >= all(middle, turn, k - 1));
    assert.equal(all(middle, turn, 0), 0);
  }
});

const mesh = (name) =>
  Object.assign(
    new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial()),
    { name },
  );
const pedestal = (code, x) => {
  const group = new THREE.Group(),
    plate = mesh("designation");
  plate.userData.nameplate = code;
  group.add(plate, ...deck_parts());
  group.position.x = x;
  return group;
};

test("every pedestal of a room gets the same beam, and the stone their light", () => {
  const room = new THREE.Group(),
    floor = mesh("floor"),
    torch = mesh("torch-1_bronze");
  room.position.y = -2; // as the preview places it
  room.add(floor, torch, pedestal("W9-N1a", 1), pedestal("W9-N1b", -1));
  assert.equal(light_pedestals(room), 2);
  const beams = [];
  room.traverse((part) => part.name === "beam" && beams.push(part));
  assert.equal(beams.length, 2);
  assert.equal(beams[0].geometry, beams[1].geometry);
  assert.ok(beams.every(({ userData }) => userData.inventory_effect));
  // Each has its own strength, though they share a material.
  const { uStrength } = beams[0].material.uniforms;
  beams[0].userData.level = 0.25;
  for (const [i, strength] of [
    [0, BEAM.strength / 4],
    [1, BEAM.strength],
  ]) {
    beams[i].onBeforeRender();
    assert.equal(uStrength.value, strength);
    assert.ok(beams[i].material.uniformsNeedUpdate);
  }
  assert.equal(beams[0].material, beams[1].material);
  assert.ok(BEAM.strength < 0.03, "far fainter than an arrival");
  // Parallel, as wide as the white of the deck, and up into the dark.
  const { radiusTop, radiusBottom } = beams[0].geometry.parameters;
  assert.ok(Math.abs(radiusTop - 0.2) < 1e-6 && radiusTop === radiusBottom);
  assert.ok(BEAM.height >= 10 && BEAM.height < 12);
  const { spill, position } = floor.geometry.attributes;
  assert.equal(spill.count, position.count);
  assert.ok(Math.min(...spill.array.filter((_, i) => i % 4 === 3)) > 0);
  assert.equal(torch.geometry.attributes.spill, undefined);
});

test("a model without pedestals stays as it is", () => {
  const rock = mesh("rock");
  assert.equal(light_pedestals(new THREE.Group().add(rock)), 0);
  assert.equal(rock.geometry.attributes.spill, undefined);
});
