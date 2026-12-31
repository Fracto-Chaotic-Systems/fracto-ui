/**
 * The torch room pedestal: one model for every torch room and world (material
 * "torch-room-pedestal"; its parts are described in the asset service's
 * scripts/generate_pedestal.py). What differs is added here: the room code etched into
 * the brass nameplate, and the light of the torch while a docent arrives.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { hsv } from "../population/KitGenes.js";
import { simplify_now } from "../population/KitSimplify.js";

export const PEDESTAL_ASSET = "torch-room-pedestal";
export const PEDESTAL_HEIGHT = 0.1; // metres
/** Height of the etched letters, metres: enough to tell whether they can be read. */
export const PEDESTAL_LETTERS = 0.03;
const PLATE = { width: 0.2, height: 0.048, margin: 0.013 }; // the blank nameplate, metres
const PIXELS = 3200; // per metre of plate
const FONT = '"Trebuchet MS", "Segoe UI", Arial, sans-serif';
const BEAM = { height: 2.3, radius: 0.19 };

export const pedestal_url = (base = import.meta.env.BASE_URL) =>
  `${base}api/asset/environment-catalog/${PEDESTAL_ASSET}/files/runtime/pedestal.glb`;

/** Letter size and place for a text on a plate, so that its ink sits exactly in the middle. */
export function lettering(context, width, height, text) {
  let size = (PEDESTAL_LETTERS / PLATE.height) * height * 1.39; // capitals are 0.72 of the size
  const measure = () => {
    context.font = `800 ${size}px ${FONT}`;
    return context.measureText(text);
  };
  const room = width - (2 * PLATE.margin * height) / PLATE.height,
    wide = measure().width;
  if (wide > room) size *= room / wide;
  const ink = measure();
  return {
    x: (width - ink.actualBoundingBoxRight + ink.actualBoundingBoxLeft) / 2,
    y:
      (height + ink.actualBoundingBoxAscent - ink.actualBoundingBoxDescent) / 2,
    width: ink.width,
  };
}

/** Etches a text into a copy of the brass: dark in the cut, bright along its lower edge. */
export function etch(context, width, height, text) {
  context.textAlign = "left";
  context.textBaseline = "alphabetic";
  const { x, y } = lettering(context, width, height, text);
  for (const [colour, shift] of [
    ["rgba(255, 238, 190, 0.5)", height * 0.018],
    ["rgba(40, 20, 4, 0.55)", -height * 0.018],
    ["#170b04", 0],
  ]) {
    context.fillStyle = colour;
    context.fillText(text, x + shift * 0.6, y + shift);
  }
  // a little heavier, so that it still reads from across the room
  context.lineWidth = height * 0.03;
  context.lineJoin = "round";
  context.strokeStyle = context.fillStyle;
  context.strokeText(text, x, y);
}

/** How wide the plate must be, in metres, to carry a code comfortably. */
function plate_width(text) {
  const context = document.createElement("canvas").getContext("2d");
  context.font = `800 100px ${FONT}`;
  const wide =
    (context.measureText(text).width / 100) * PEDESTAL_LETTERS * 1.39;
  return Math.min(PLATE.width, wide + 2 * PLATE.margin);
}

/** The model's plate with its ends drawn in; corners and edges keep their shape. */
function fitted(plate, width) {
  const geometry = plate.clone(),
    { position, normal, uv } = geometry.attributes,
    keep = PLATE.width / 2 - 0.01, // beyond this the plate has its corners
    half = width / 2;
  const angle = []; // of every point round the pedestal, as metres along the plate
  let most = 0;
  for (let i = 0; i < position.count; i++) {
    angle[i] = Math.atan2(position.getX(i), position.getZ(i));
    most = Math.max(most, Math.abs(angle[i]));
  }
  const metre = PLATE.width / 2 / most;
  for (let i = 0; i < position.count; i++) {
    const x = angle[i] * metre,
      far = Math.abs(x),
      to =
        Math.sign(x) *
        (far > keep
          ? far - PLATE.width / 2 + half
          : (far * (half - 0.01)) / keep),
      by = (to - x) / metre,
      [c, s] = [Math.cos(by), Math.sin(by)];
    for (const list of [position, normal]) {
      const [px, pz] = [list.getX(i), list.getZ(i)];
      list.setX(i, px * c + pz * s);
      list.setZ(i, pz * c - px * s);
    }
    uv.setX(i, 0.5 + to / width);
  }
  return geometry;
}

function etched(brass, text, width) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * PIXELS);
  canvas.height = Math.round(PLATE.height * PIXELS);
  const context = canvas.getContext("2d"),
    { width: w, height: h } = canvas;
  context.drawImage(brass.image, 0, 0, w, h);
  // a fine line just inside the edge
  const inset = 0.0035 * PIXELS;
  context.lineWidth = 0.0007 * PIXELS;
  context.strokeStyle = "rgba(45, 24, 6, 0.75)";
  context.beginPath();
  context.roundRect(inset, inset, w - 2 * inset, h - 2 * inset, 0.004 * PIXELS);
  context.stroke();
  etch(context, w, h, text);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = brass.flipY;
  texture.anisotropy = 8;
  return texture;
}

// what is left of the model's triangles, and by how much it may differ, in metres, for each
// level of detail of the docent that stands on it (population/KitDetail.js)
const LEVELS = [
  { share: 1, error: 0 },
  { share: 0.4, error: 0.001 },
  { share: 0.2, error: 0.002 },
  { share: 0.09, error: 0.005 },
  { share: 0.04, error: 0.01 },
];
/** Shorter lists of triangles for a geometry, full first. */
function rougher({ attributes: { position }, index }) {
  const places = new Map(),
    source = new Uint32Array(position.count),
    list = [];
  for (let i = 0; i < position.count; i++) {
    const p = [position.getX(i), position.getY(i), position.getZ(i)],
      key = p.map((x) => Math.round(x * 1e5)).join();
    if (!places.has(key)) {
      places.set(key, places.size);
      list.push(...p);
    }
    source[i] = places.get(key);
  }
  const all = Uint32Array.from(
    index?.array ?? { length: position.count },
    (x, i) => (index ? x : i),
  );
  return [
    new THREE.BufferAttribute(all, 1),
    ...simplify_now(
      { position: Float32Array.from(list), source, index: all },
      LEVELS.slice(1).map(({ share, error }, i) => ({
        count: Math.round((all.length / 3) * share),
        error,
        loose: i > 1,
      })),
    ).map((made) => new THREE.BufferAttribute(made.index, 1)),
  ];
}

/** A shaft of light: strongest at the deck, gone at the top. */
function beam_geometry() {
  const geometry = new THREE.CylinderGeometry(
      BEAM.radius * 1.25,
      BEAM.radius,
      BEAM.height,
      48,
      12,
      true,
    ),
    { position } = geometry.attributes,
    colour = new Float32Array(position.count * 4).fill(1);
  geometry.translate(0, BEAM.height / 2 + PEDESTAL_HEIGHT, 0);
  for (let i = 0; i < position.count; i++) {
    const up = (position.getY(i) - PEDESTAL_HEIGHT) / BEAM.height;
    colour[i * 4 + 3] = (1 - up) ** 1.6;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colour, 4));
  return geometry;
}

/** Etches a code into a blank nameplate and draws the plate in to fit; returns what is its own now. */
export function letter_nameplate(plate, code) {
  const width = plate_width(code),
    brass = plate.material.clone();
  brass.map = etched(brass.map, code, width);
  plate.material = brass;
  plate.geometry = fitted(plate.geometry, width);
  return [brass, brass.map, plate.geometry];
}

/** Letters every plate of a model that says what stands on it (glTF `extras.nameplate`). */
export function letter_nameplates(model) {
  model.traverse((part) => {
    if (part.isMesh && part.userData.nameplate)
      letter_nameplate(part, part.userData.nameplate);
  });
}

/**
 * The torch's light on one pedestal while a docent arrives: { set(0..1), dispose }. It comes on top of
 * the white that ring and deck always give.
 */
export function create_arrival_light(root, colour, shaft = null) {
  const own = [],
    glowing = [];
  root.traverse((part) => {
    const much = { light: 2.4, "white metal": 0.3 }[part.material?.name];
    if (!part.isMesh || !much) return;
    part.material = part.material.clone();
    own.push(part.material);
    glowing.push({
      emissive: part.material.emissive,
      rest: part.material.emissive.clone(),
      much,
    });
  });
  if (!shaft) own.push((shaft = beam_geometry()));
  const glow = new THREE.MeshBasicMaterial({
      color: colour,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
    beam = new THREE.Mesh(shaft, glow);
  own.push(glow);
  root.add(beam);
  const set = (amount) => {
    for (const { emissive, rest, much } of glowing)
      emissive
        .copy(colour)
        .multiplyScalar(much * amount)
        .add(rest);
    glow.opacity = 0.3 * amount;
    beam.visible = amount > 0.002;
  };
  set(0);
  return {
    set,
    dispose() {
      for (const item of own) item.dispose();
      beam.removeFromParent();
    },
  };
}

/**
 * Loads the model once and makes pedestals of it.
 * `create({ code, hue })` gives { root, light(0..1), detail(level), dispose }; `costs`: the
 * triangles of one pedestal at each level.
 */
export async function load_pedestals(renderer, url = pedestal_url()) {
  const { scene } = await new GLTFLoader().loadAsync(url),
    generator = new THREE.PMREMGenerator(renderer),
    room = new RoomEnvironment(),
    around = generator.fromScene(room, 0.04);
  generator.dispose();
  room.dispose?.();
  const shared = new Set(),
    lists = new Map(), // part → its triangles at each level
    forms = new Map(); // part → its geometry at each level, for all pedestals
  scene.traverse((part) => {
    if (!part.isMesh) return;
    const made = rougher(part.geometry);
    lists.set(part.name, made);
    forms.set(
      part.name,
      made.map((index) => {
        const geometry = new THREE.BufferGeometry();
        for (const [name, item] of Object.entries(part.geometry.attributes))
          geometry.setAttribute(name, item);
        geometry.setIndex(index);
        shared.add(geometry);
        return geometry;
      }),
    );
    // metal needs something to reflect; only the pedestal gets it, so nothing else changes
    part.material.envMap = around.texture;
    part.material.envMapIntensity =
      part.name === "platform" ? 0.75 : part.name === "metal" ? 1.35 : 0.9;
    for (const item of [
      part.geometry,
      part.material,
      part.material.map,
      part.material.normalMap,
    ])
      if (item) shared.add(item);
    if (part.material.map) part.material.map.anisotropy = 8;
  });
  const shaft = beam_geometry();
  shared.add(shaft);
  return {
    costs: LEVELS.map((_, at) =>
      [...lists.values()].reduce((sum, list) => sum + list[at].count / 3, 0),
    ),
    create({ code, hue }) {
      const root = scene.clone(true),
        own = [],
        colour = new THREE.Color(...hsv(hue, 0.9, 1));
      const parts = [];
      root.traverse((part) => part.isMesh && parts.push(part));
      let level = 0,
        plate_list = null; // its own, full
      const plate = root.getObjectByName("designation");
      own.push(...letter_nameplate(plate, code));
      plate_list = plate.geometry.index;
      const arrival = create_arrival_light(root, colour, shaft);
      return {
        root,
        colour,
        light: arrival.set,
        detail(next) {
          if (next === level) return;
          level = next;
          for (const part of parts)
            if (part.name !== "designation")
              part.geometry = forms.get(part.name)[level];
            else
              part.geometry.setIndex(
                level ? lists.get(part.name)[level] : plate_list,
              );
        },
        dispose() {
          // the rougher lists are everybody's
          root.getObjectByName("designation").geometry.setIndex(plate_list);
          arrival.dispose();
          for (const item of own) item.dispose();
          root.removeFromParent();
        },
      };
    },
    dispose() {
      for (const item of shared) item.dispose();
      around.dispose();
    },
  };
}
