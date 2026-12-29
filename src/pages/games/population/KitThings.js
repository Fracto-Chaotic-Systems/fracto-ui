/**
 * Things a docent has in its hand. A movement says what (rule `holds`, KitMovement.js: `what`, `side`, `handle`, and frame by
 * frame how much of it is there and how much it burns); the kit says how a handle lies in the hand that closes around it
 * (`hands.handles`); the thing is a model of the asset library whose origin is the middle of its grip, Y up, in metres for
 * the kit's own hand. So it fits every docent: it grows and shrinks with the hand.
 *
 * What burns is one of the material effects of the model, with the flame in the colour of the docent's torch.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import {
  FIRE_CARDINALITIES,
  material_effects_or_empty,
  resolve_fire_colors,
} from "@fracto/sdk/FractoMaterialEffects.js";
import { create_fire_effect } from "../effects/FireEffect.js";
import { world_base } from "./KitGenes.js";
import { inverse, rotate } from "./KitMovement.js";

const SHINE = 0.35; // of the flame's height above its foot: where its light comes from
const { hypot } = Math;

export const thing_url = (name, base = import.meta.env.BASE_URL) =>
  `${base}api/asset/environment-catalog/${name}/files/runtime/${name.replaceAll("-", "_")}.glb`;

/** The models, each fetched when it is first held. `on_ready` hears when one has come. */
export function create_things(renderer, { on_ready, on_problem, url = thing_url } = {}) {
  const known = new Map(); // name → { scene, effects }, or null while it is on its way
  let around = null,
    disposed = false;
  const metal = (scene) => {
    // metal needs something to reflect, as the pedestal has it
    if (!around) {
      const generator = new THREE.PMREMGenerator(renderer),
        room = new RoomEnvironment();
      around = generator.fromScene(room, 0.04);
      generator.dispose();
      room.dispose?.();
    }
    scene.traverse(({ material }) => {
      if (!material) return;
      material.envMap = around.texture;
      if (material.map) material.map.anisotropy = 8;
    });
  };
  const free = ({ scene }) =>
    scene.traverse(({ geometry, material }) => {
      geometry?.dispose();
      for (const value of Object.values(material ?? {}))
        if (value?.isTexture && value !== around?.texture) value.dispose();
      material?.dispose();
    });
  return {
    /** The model, or null as long as it is not there. */
    get(name) {
      if (!known.has(name)) {
        known.set(name, null);
        new GLTFLoader().loadAsync(url(name)).then(
          ({ scene, asset }) => {
            const thing = {
              scene,
              effects: material_effects_or_empty(asset.extras?.effects),
            };
            if (disposed) return free(thing);
            metal(scene);
            known.set(name, thing);
            on_ready?.();
          },
          (error) => {
            console.error(error);
            on_problem?.();
          },
        );
      }
      return known.get(name);
    },
    dispose() {
      disposed = true;
      for (const thing of known.values()) if (thing) free(thing);
      around?.dispose();
    },
  };
}

/** How large an individual's hand is, to the kit's own. `head`: its joints at rest. */
export function hand_size(kit, { head }, side) {
  const { joints } = kit.hands.sides[side],
    names = ["index_01", "middle_01", "ring_01", "pinky_01"],
    wrist = head[kit.joint[`hand_${side}`]];
  const sum = (list) => list.reduce((all, p) => all + hypot(...p), 0);
  return (
    sum(
      names.map((name) =>
        head[kit.joint[`${name}_${side}`]].map((x, c) => x - wrist[c]),
      ),
    ) / sum(names.map((name) => joints[name]))
  );
}

/** Where a handle lies in a hand, as the hand's joint sees it: { place, turn, size }. */
export function grip_of(kit, body, side, handle) {
  const grip = kit.hands?.handles?.[handle]?.[side],
    joint = kit.joint[`hand_${side}`];
  if (!grip || joint === undefined) return null;
  const back = inverse(body.rest[joint]),
    size = hand_size(kit, body, side),
    way = new THREE.Vector3(...rotate(back, grip.way)).normalize();
  return {
    joint,
    size,
    place: rotate(back, grip.at).map((x) => x * size),
    turn: new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      way,
    ),
  };
}

/** What one docent holds. `bones`: its joints as they are drawn. */
export function hold_things(kit, body, bones, world, things) {
  const base = world_base(world),
    cardinality = FIRE_CARDINALITIES.includes(base) ? base : undefined,
    colour = new THREE.Color(resolve_fire_colors(cardinality).body).lerp(
      new THREE.Color(resolve_fire_colors(cardinality).core),
      0.3,
    ),
    held = new Map(); // what and where → { root, fires, burns }
  const take = ({ what, side, handle }) => {
    const thing = things.get(what),
      grip = thing && grip_of(kit, body, side, handle);
    if (!grip) return null;
    const root = new THREE.Group(),
      model = thing.scene.clone(true);
    root.name = what;
    root.position.set(...grip.place);
    root.quaternion.copy(grip.turn);
    root.add(model);
    // its light is one of the stage's lamps, or every torch would cost all of them
    const fires = thing.effects.map((effect) => ({
      height: effect.size,
      effect: create_fire_effect({ ...effect, light: false }, { cardinality }),
    }));
    for (const { effect } of fires) root.add(effect.object);
    bones[grip.joint].add(root);
    return { root, fires, size: grip.size, burns: 0 };
  };
  return {
    /** `holds`: of a pose. */
    show(holds = []) {
      const now = new Set();
      for (const item of holds) {
        const key = `${item.what} ${item.side} ${item.handle}`;
        if (item.there <= 0) continue;
        if (!held.has(key)) {
          const taken = take(item);
          if (!taken) continue;
          held.set(key, taken);
        }
        now.add(key);
        const one = held.get(key);
        one.root.visible = true;
        one.root.scale.setScalar(one.size * item.there);
        one.burns = item.burns;
        for (const { effect } of one.fires) {
          effect.object.visible = item.burns > 0.01;
          effect.object.scale.setScalar(Math.max(0.01, item.burns));
        }
      }
      for (const [key, one] of held)
        if (!now.has(key)) {
          one.root.visible = false;
          one.burns = 0;
        }
    },
    /** Flames go on: `delta` seconds later. */
    update(delta, camera, height) {
      for (const { root, fires } of held.values())
        if (root.visible)
          for (const { effect } of fires) effect.update(delta, camera, height);
    },
    /** What burns now: [{ place, strength, colour }], places in the world. */
    flames() {
      return [...held.values()].flatMap(({ root, fires, burns }) =>
        root.visible && burns > 0
          ? fires.map(({ effect: { object }, height }) => {
              const place = object.getWorldPosition(new THREE.Vector3());
              place.y += SHINE * height * object.getWorldScale(new THREE.Vector3()).y;
              return { place, strength: burns, colour };
            })
          : [],
      );
    },
    dispose() {
      for (const { root, fires } of held.values()) {
        for (const { effect } of fires) effect.dispose();
        root.removeFromParent();
      }
      held.clear();
    },
  };
}
