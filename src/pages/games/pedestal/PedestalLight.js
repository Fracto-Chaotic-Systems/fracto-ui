/**
 * What the pedestals of a torch room give off in the dark: over each a beam of white light
 * (PedestalBeam.js), far weaker than that of an arrival (Pedestal.js), and the light it spreads on the
 * stone and carpet around. The white parts themselves glow in the model.
 *
 * Neither pedestals nor stone ever move, so the light that reaches the stone is worked out once,
 * for every point of its geometry. Up to 33 real lights would take most of the time of a picture.
 */
import * as THREE from "three";
import { PEDESTAL_HEIGHT } from "./Pedestal.js";
import { define_beam } from "./PedestalBeam.js";

/** `above` the deck, in metres: from there it shines; `strength`: on what faces it a metre away. */
export const SPILL = { above: 0.45, strength: 0.1 };
const WHITE = 0xf2f6ff;

/**
 * The light of `lamps` ([x, y, z] each) at these points: four numbers a point, where
 * it comes from on the whole, as long as it is strong, and how much it is from all sides.
 */
export function spill_at(positions, lamps) {
  const out = new Float32Array((positions.length / 3) * 4);
  for (let i = 0, k = 0; i < positions.length; i += 3, k += 4)
    for (const [x, y, z] of lamps) {
      const dx = x - positions[i],
        dy = y - positions[i + 1],
        dz = z - positions[i + 2],
        far2 = Math.max(0.04, dx * dx + dy * dy + dz * dz),
        light = 1 / far2,
        each = light / Math.sqrt(far2);
      out[k] += dx * each;
      out[k + 1] += dy * each;
      out[k + 2] += dz * each;
      out[k + 3] += light;
    }
  return out;
}

/** A material that also shows the attribute `spill` of its geometry. */
function show_spill(material) {
  const uniform = {
    value: new THREE.Color(WHITE).multiplyScalar(SPILL.strength),
  };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSpill = uniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec4 spill;\nvarying vec4 vSpill;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
  vec3 from = normalMatrix * spill.xyz;
  vSpill = vec4(from * length(spill.xyz) / max(length(from), 1e-6), spill.w);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform vec3 uSpill;\nvarying vec4 vSpill;",
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
  // mostly on what faces it, so that the relief shows; a little gets everywhere
  totalEmissiveRadiance += diffuseColor.rgb * uSpill
    * (0.85 * max(dot(normal, vSpill.xyz), 0.0) + 0.15 * vSpill.w);`,
      );
  };
  material.customProgramCacheKey = () => "pedestal-spill";
}

/** Lights every pedestal of a loaded torch room; returns how many there are. */
export function light_pedestals(model) {
  const pedestals = [];
  model.traverse((part) => {
    if (part.userData.nameplate) pedestals.push(part.parent);
  });
  if (!pedestals.length) return 0;
  model.updateMatrixWorld(true);
  const height = PEDESTAL_HEIGHT + SPILL.above,
    lit = new Set(), // materials
    known = new Set(), // geometries
    place = new THREE.Vector3();
  const spill = (mesh, lamps) => {
    const { geometry, material } = mesh;
    if (!known.has(geometry)) {
      known.add(geometry);
      geometry.setAttribute(
        "spill",
        new THREE.BufferAttribute(
          spill_at(geometry.attributes.position.array, lamps),
          4,
        ),
      );
    }
    if (!lit.has(material)) {
      lit.add(material);
      show_spill(material);
    }
  };
  // The parts of a pedestal by its own light only, which is the same for all of them.
  const own = new Set();
  for (const pedestal of pedestals)
    pedestal.traverse((part) => {
      if (!part.isMesh) return;
      own.add(part);
      spill(part, [[0, height, 0]]);
    });
  model.traverse((mesh) => {
    // Torches hang many times from one geometry, and are bright enough.
    if (!mesh.isMesh || own.has(mesh) || mesh.name.startsWith("torch")) return;
    spill(
      mesh,
      pedestals.map((pedestal) =>
        mesh
          .worldToLocal(pedestal.localToWorld(place.set(0, height, 0)))
          .toArray(),
      ),
    );
  });
  const beam = define_beam(
    pedestals[0].children.filter(({ isMesh }) => isMesh),
  );
  for (const pedestal of pedestals) pedestal.add(beam());
  return pedestals.length;
}
