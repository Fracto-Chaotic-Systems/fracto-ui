/**
 * The torch room pedestal: one model for every torch room and world (material
 * "torch-room-pedestal"; its parts are described in the asset service's
 * scripts/generate_pedestal.py). What differs is added here: the room code etched into
 * the brass band, and the light of the torch while a docent arrives.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { hsv } from "../population/KitGenes.js";

export const PEDESTAL_ASSET = "torch-room-pedestal";
export const PEDESTAL_HEIGHT = 0.1; // metres
/** Height of the etched letters, metres: enough to tell whether they can be read. */
export const PEDESTAL_LETTERS = 0.034;
const BEAM = { height: 2.3, radius: 0.19 };

export const pedestal_url = (base = import.meta.env.BASE_URL) =>
  `${base}api/asset/environment-catalog/${PEDESTAL_ASSET}/files/runtime/pedestal.glb`;

/** Etches a text into a copy of the brass: dark in the cut, bright along its lower edge. */
export function etch(context, width, height, text) {
  const middle = height * 0.52;
  let size = height * 0.86;
  const font = () =>
    (context.font = `800 ${size}px "Trebuchet MS", "Segoe UI", Arial, sans-serif`);
  font();
  const wide = context.measureText(text).width;
  if (wide > width * 0.8) size *= (width * 0.8) / wide;
  font();
  context.textAlign = "center";
  context.textBaseline = "middle";
  for (const [colour, shift] of [
    ["rgba(255, 238, 190, 0.5)", height * 0.018],
    ["rgba(40, 20, 4, 0.55)", -height * 0.018],
    ["#170b04", 0],
  ]) {
    context.fillStyle = colour;
    context.fillText(text, width / 2 + shift * 0.6, middle + shift);
  }
  // a little heavier, so that it still reads from across the room
  context.lineWidth = height * 0.03;
  context.lineJoin = "round";
  context.strokeStyle = context.fillStyle;
  context.strokeText?.(text, width / 2, middle);
}

function etched(brass, text) {
  const image = brass.image,
    canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  etch(context, canvas.width, canvas.height, text);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = brass.flipY;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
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

/**
 * Loads the model once and makes pedestals of it.
 * `create({ code, hue })` gives { root, light(0..1), dispose }.
 */
export async function load_pedestals(renderer, url = pedestal_url()) {
  const { scene } = await new GLTFLoader().loadAsync(url),
    generator = new THREE.PMREMGenerator(renderer),
    room = new RoomEnvironment(),
    around = generator.fromScene(room, 0.04);
  generator.dispose();
  room.dispose?.();
  const shared = new Set();
  scene.traverse((part) => {
    if (!part.isMesh) return;
    // metal needs something to reflect; only the pedestal gets it, so nothing else changes
    part.material.envMap = around.texture;
    part.material.envMapIntensity = part.name === "platform" ? 0.75 : 0.9;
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
    create({ code, hue }) {
      const root = scene.clone(true),
        own = [],
        colour = new THREE.Color(...hsv(hue, 0.9, 1));
      const copy = (name, change) => {
        const part = root.getObjectByName(name);
        part.material = part.material.clone();
        own.push(part.material);
        change(part.material);
        return part.material;
      };
      copy("designation", (brass) => {
        brass.map = etched(brass.map, code);
        own.push(brass.map);
      });
      const ring = copy("light", (glass) => glass.emissive.copy(colour)),
        deck = copy("platform", (metal) => metal.emissive.copy(colour)),
        glow = new THREE.MeshBasicMaterial({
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
      const light = (amount) => {
        ring.emissiveIntensity = 2.4 * amount;
        deck.emissiveIntensity = 0.3 * amount;
        glow.opacity = 0.3 * amount;
        beam.visible = amount > 0.002;
      };
      light(0);
      return {
        root,
        colour,
        light,
        dispose() {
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
