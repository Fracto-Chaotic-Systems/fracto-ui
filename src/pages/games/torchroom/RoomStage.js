/**
 * A torch room of the library as the stage of its docents (population/PopulationScene.js, `room`): the
 * model with its fires, shadows, pedestals and beams, where everybody stands, and what of the room is to
 * be seen. Looked at from outside, the wall on the near side is not there, nor is the door, if it is there.
 */
import * as THREE from "three";
import { WORLD_LAYOUTS } from "@fracto/sdk/game/WorldLayouts.js";
import { cast_marked_shadows, shadow_turns } from "../InventoryShadows.js";
import { create_material_effects } from "../effects/MaterialEffects.js";
import { long_arrival } from "../pedestal/Arrival.js";
import {
  PEDESTAL_HEIGHT,
  create_arrival_light,
  letter_nameplates,
} from "../pedestal/Pedestal.js";
import { light_pedestals } from "../pedestal/PedestalLight.js";
import { hsv } from "../population/KitGenes.js";

/** Parts that can be shown or hidden. */
export const ROOM_PARTS = ["walls", "door", "pedestals", "beams"];
/** Metres from which docents drop: where the dark is complete. */
export const FALL = 10;
const DISK_LIGHT = { wide: 2, high: 3 }; // times the light of a pedestal: one is in the midst of it
const FADE = 0.3; // seconds in which a beam goes out under the feet of a docent, or comes back
const NEAR = 0.12; // metres by which stones may stand out of the wall
const ROOM_ID = /^torch-room-(\d\d)$/;

/** The plan layout a model of the library was made from; null, if it is not a torch room. */
export function layout_of(id) {
  const world = Number(ROOM_ID.exec(id)?.[1]);
  return WORLD_LAYOUTS.find((layout) => layout.world === world) ?? null;
}

/** Everybody's place: { code, x, y, z, turn, row }, ring by ring, `turn` about Y to face the centre. */
export function room_places(model, layout) {
  const row = new Map(
    layout.rings.flatMap(({ emblems }, i) =>
      emblems.map(({ code }) => [code, i]),
    ),
  );
  const places = [];
  model.traverse((part) => {
    const code = part.userData.nameplate;
    if (!code || !row.has(code)) return;
    const { x, y, z } = part.parent.position;
    places.push({
      code,
      ...{ x, y, z },
      turn: Math.atan2(-x, -z),
      row: row.get(code),
      pedestal: part.parent,
    });
  });
  return places.sort((a, b) => a.row - b.row);
}

const SLOPE = THREE.MathUtils.degToRad(30); // steep enough to see the door over whoever stands in front
/**
 * Where to look from, so that all of the floor is seen, whoever stands on it, and the torches over the
 * door on the far side: { from, to }, as near as that can be. `fov` in degrees, `aspect` of the picture.
 */
export function room_view(radius, fov, aspect, margin = 0.94) {
  const flat = Math.tan(THREE.MathUtils.degToRad(fov / 2)),
    [c, s] = [Math.cos(SLOPE), Math.sin(SLOPE)],
    needed = [
      [-radius, 0, 0],
      [0, 0, radius],
      [-0.6 * radius, 0, 0.8 * radius],
      [radius, 3.3, 0],
    ];
  /** Whether everything is in the picture from `far` away, looking at the height `y`. */
  const fits = (far, y) =>
    needed.every(([px, py, pz]) => {
      const [x, up] = [px + c * far, py - y - s * far],
        deep = x * c - up * s,
        high = x * s + up * c;
      return (
        deep > 0.1 &&
        Math.abs(high) <= margin * flat * deep &&
        Math.abs(pz) <= margin * flat * aspect * deep
      );
    });
  for (let far = radius; far < 100; far *= 1.02)
    for (let y = 0; y <= 1.6; y += 0.1)
      if (fits(far, y))
        return { from: [-c * far, y + s * far, 0], to: [0, y, 0] };
  return { from: [-c * 100, s * 100, 0], to: [0, 0, 0] };
}

/**
 * The light of the scene besides the fires, as its effects (population/PopulationEffects.js): from 0,
 * only what burns and glows in the room, to 1, as light as the preview of any model.
 */
export const room_light = (share) => ({
  direction: 160, // from behind who looks at the door
  height: 45,
  strength: 1.6 * share,
  ambient: 1.4 * share,
  front: 0.3 * share,
  back: 0.3 * share,
  backdrop: 0,
});

// A soft light over the middle of the room, which everybody faces: it falls off slowly, or the outer
// rings would be in the dark.
const MIDDLE = { height: 1.9, strength: 7, decay: 1, colour: 0xfff4e6 };

/** Leaves out of a material what belongs to the wall and is nearer than the inside of the room. */
function only_far_side(material, uniforms) {
  const own = material.clone(),
    before = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  own.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vInRoom;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n  vInRoom = (modelMatrix * vec4(position, 1.0)).xyz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float uWall, uFoot, uShown;\nvarying vec3 vInRoom;",
      )
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
  if (length(vInRoom.xz) > uWall && vInRoom.y > uFoot
    && (uShown < 0.5 || dot(vInRoom.xz, cameraPosition.xz - vInRoom.xz) > 0.0)) discard;`,
      );
  };
  own.customProgramCacheKey = () => `${key} far side`;
  return own;
}

/** `asset`: its record in the catalog; `model`: loaded by InventoryModelLoader.js. */
export function create_room_stage({ asset, model }) {
  const layout = layout_of(asset.id),
    metre = layout.plan.metres_per_unit,
    radius = layout.plan.wall * metre,
    level = Math.max(...layout.rings.map((ring) => ring.elevation_m)); // of the last ring
  letter_nameplates(model);
  light_pedestals(model);
  const places = room_places(model, layout),
    by_code = new Map(places.map((place) => [place.code, place])),
    effects = create_material_effects(asset.effects),
    root = new THREE.Group(),
    far_side = {
      uWall: { value: radius - NEAR },
      uShown: { value: 1 },
    },
    shown = Object.fromEntries(ROOM_PARTS.map((name) => [name, true])),
    own = new Set(); // materials
  const middle = new THREE.PointLight(MIDDLE.colour, 0, 0, MIDDLE.decay);
  middle.position.y = MIDDLE.height;
  root.add(model, effects.object, middle);
  const named = (name) => {
    const list = [];
    // a part of several materials is a group of that name
    model.traverse((part) => {
      let up = part;
      while (up && up !== model && up.name !== name) up = up.parent;
      if (part.isMesh && up?.name === name) list.push(part);
    });
    return list;
  };
  for (const [name, foot] of [
    ["wall", -1],
    ["mortar", level + 0.01], // the bed of the joints lies under the floor as well
  ])
    for (const mesh of named(name)) {
      mesh.material = only_far_side(mesh.material, {
        ...far_side,
        uFoot: { value: foot },
      });
      own.add(mesh.material);
    }
  const door = [...named("frame"), ...named("doorway"), ...named("torches")],
    flames = [],
    lamps = [],
    beams = [];
  effects.object.traverse((part) => {
    if (part.isLight) lamps.push(part);
    else if (part.isMesh || part.isPoints) flames.push(part);
  });
  model.traverse((part) => part.name === "beam" && beams.push(part));
  const taken = new Set(); // pedestals on which somebody stands
  const door_at = layout.plan.wall * metre - 0.3;
  // The light in which the player comes down on the disk, as docents do on their pedestals.
  const disk = new THREE.Group();
  disk.scale.set(DISK_LIGHT.wide, DISK_LIGHT.high, DISK_LIGHT.wide);
  disk.position.y = -PEDESTAL_HEIGHT * DISK_LIGHT.high; // it begins at the floor
  root.add(disk);
  let disk_light = null;
  let turns = null;

  const show = () => {
    far_side.uShown.value = shown.walls ? 1 : 0;
    for (const { pedestal } of places) pedestal.visible = shown.pedestals;
    turns?.all();
  };
  show();
  return {
    root,
    radius,
    places,
    arrival: long_arrival(FALL),
    place_of: (code) => by_code.get(code) ?? null,
    /** Once the renderer is there: shadows of the torches. */
    attach(renderer) {
      if (cast_marked_shadows(renderer, model))
        turns = shadow_turns(effects.object);
    },
    /** As PopulationScene uses pedestals; these are part of the room already. */
    pedestals: {
      costs: [], // counted with the room
      create({ code, hue }) {
        const { pedestal } = by_code.get(code),
          colour = new THREE.Color(...hsv(hue, 0.9, 1));
        let light = null;
        return {
          root: new THREE.Group(),
          colour,
          light(amount) {
            if (!light && amount <= 0) return;
            light ??= create_arrival_light(pedestal, colour);
            light.set(amount);
          },
          detail() {},
          /** Whoever stands on it is in the way of its beam. */
          stand(there) {
            if (there) taken.add(pedestal);
            else taken.delete(pedestal);
          },
          dispose() {
            taken.delete(pedestal);
            light?.dispose();
          },
        };
      },
      dispose() {},
    },
    /** `next`: { walls, door, pedestals, beams }, those that change. */
    set_parts(next) {
      Object.assign(shown, next);
      show();
    },
    /** The light over the disk, from 0 to 1, in the torch's colour. */
    light_disk(amount, colour) {
      if (!disk_light && amount <= 0) return;
      disk_light ??= create_arrival_light(disk, colour);
      disk_light.set(amount);
    },
    /** `share`: from 0 to 1, as `room_light`. */
    set_light(share) {
      middle.intensity = MIDDLE.strength * share;
    },
    look(camera, controls) {
      const { from, to } = room_view(radius, camera.fov, camera.aspect);
      camera.position.set(...from);
      controls.target.set(...to);
    },
    update(delta, camera, height) {
      effects.update(delta, camera, height);
      for (const beam of beams) {
        const to = taken.has(beam.parent) ? 0 : 1,
          { level } = beam.userData,
          step = delta > 0 ? delta / FADE : 1; // held still: at once
        beam.userData.level =
          level + Math.min(step, Math.max(-step, to - level));
        beam.visible = shown.beams && beam.userData.level > 0;
      }
      // Put out rather than taken away: another number of lights would mean new shaders for everything.
      if (!shown.door) for (const lamp of lamps) lamp.intensity = 0;
      else if (delta > 0) turns?.next();
      // the door, as the wall it is in, is not seen from behind
      const visible = shown.door && camera.position.x < door_at;
      for (const part of [...door, ...flames])
        if (part.visible !== visible) part.visible = visible;
    },
    dispose() {
      effects.dispose();
      disk_light?.dispose();
      const free = new Set(own);
      model.traverse(({ geometry, material }) => {
        if (geometry) free.add(geometry);
        for (const one of [material].flat().filter(Boolean)) {
          free.add(one);
          for (const value of Object.values(one))
            if (value?.isTexture) free.add(value);
        }
      });
      for (const item of free) item.dispose();
      root.removeFromParent();
    },
  };
}
