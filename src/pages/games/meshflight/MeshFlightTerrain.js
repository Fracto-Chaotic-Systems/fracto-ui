import { stable_json } from "@fracto/sdk/terrain/Identity.js";
import { TERRAIN_MESH_PROFILE_V2 } from "@fracto/sdk/terrain/Profile.js";
import * as THREE from "three";
import { sha256 } from "@noble/hashes/sha2.js";
import { decode_terrain_gzip_v2 } from "@fracto/sdk/terrain/MeshV2.js";
import { terrain_pixels_v2 } from "@fracto/sdk/terrain/TonePixels.js";
import {
  flight_topology,
  flight_sample,
} from "@fracto/sdk/terrain/FlightSurface.js";
import { stored_digest } from "../../assets/WindowMeshReader.js";

export async function decode_flight_mesh(
  bytes,
  { namespace, short_code, sha256: expected },
) {
  if (stored_digest(bytes) !== expected) throw Error("Flight mesh changed");
  const mesh = await decode_terrain_gzip_v2(bytes, sha256);
  if (
    mesh.metadata.namespace !== namespace ||
    mesh.metadata.short_code !== short_code
  )
    throw Error("Flight mesh identity changed");
  return mesh;
}

// Compute both endpoints in double precision before conversion to GPU floats.
// Adjacent tiles thus use the very same value on their common edge.
export function flight_bounds(
  bounds,
  mirror,
  state,
  out = new THREE.Vector4(),
) {
  const { position_re: x, position_im: y, altitude_world: h } = state;
  if (!Number.isFinite(h) || h <= 0)
    throw RangeError("Invalid flight altitude");
  const sign = mirror ? -1 : 1;
  return out.set(
    (bounds.left - x) / h,
    (y - sign * bounds.top) / h,
    (bounds.right - x) / h,
    (y - sign * bounds.bottom) / h,
  );
}

const vertexShader = `
uniform vec4 borders;
uniform vec2 relief;
attribute float elevation;
varying vec2 texel;
void main(){
  vec2 xz=mix(borders.xy,borders.zw,position.xz);
  float y=elevation*relief.x+relief.y;
  texel=min(position.xz+vec2(0.5/256.0),vec2(255.5/256.0));
  gl_Position=projectionMatrix*viewMatrix*vec4(xz.x,y,xz.y,1.0);
}`;
const fragmentShader = `
uniform sampler2D colors;
varying vec2 texel;
void main(){
  gl_FragColor=texture2D(colors,texel);
  #include <colorspace_fragment>
}`;

function grid() {
  const vertices = new Float32Array(257 * 257 * 3);
  for (let i = 0; i < 257 * 257; i++) {
    vertices[3 * i] = (i % 257) / 256;
    vertices[3 * i + 2] = Math.floor(i / 257) / 256;
  }
  return new THREE.BufferAttribute(vertices, 3);
}

// A selection is replaced as a unit. No edge overlays or per-tile height scales.
export default class MeshFlightTerrain {
  group = new THREE.Group();
  relief = new THREE.Vector2();
  patches = [];
  constructor({ placements, side = "beneath", peak = 1 }) {
    const levels = new Map(),
      files = new Map(),
      indices = new Map();
    let low = 1,
      high = 0;
    for (const { mesh, stride = 1 } of placements) {
      const m = mesh.metadata,
        level = m.short_code.length;
      if (
        stable_json(m.profile) !== stable_json(TERRAIN_MESH_PROFILE_V2) ||
        m.namespace !== placements[0].mesh.metadata.namespace ||
        ![1, 2, 4, 8].includes(stride) ||
        (levels.has(level) && levels.get(level) !== stride)
      )
        throw Error("Incompatible flight selection");
      levels.set(level, stride);
      low = Math.min(low, m.minimum_height);
      high = Math.max(high, m.maximum_height);
    }
    this.range = { low, high };
    this.set_relief(side, peak);
    const position = grid();
    for (const { mesh, stride = 1, mirror_y = false } of placements) {
      if (!files.has(mesh)) {
        const texture = new THREE.DataTexture(
          terrain_pixels_v2(mesh),
          256,
          256,
          THREE.RGBAFormat,
        );
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.needsUpdate = true;
        files.set(mesh, {
          texture,
          elevation: new THREE.BufferAttribute(mesh.heights, 1),
        });
      }
      const { texture, elevation } = files.get(mesh);
      const topology = flight_topology(mesh, stride, mirror_y);
      if (!indices.has(topology))
        indices.set(topology, new THREE.BufferAttribute(topology.indices, 1));
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", position);
      geometry.setAttribute("elevation", elevation);
      geometry.setIndex(indices.get(topology));
      const borders = new THREE.Vector4();
      const material = new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: {
          borders: { value: borders },
          relief: { value: this.relief },
          colors: { value: texture },
        },
      });
      const object = new THREE.Mesh(geometry, material);
      object.frustumCulled = false;
      this.group.add(object);
      this.patches.push({ mesh, topology, borders, object });
    }
    this.patches.sort(
      (a, b) =>
        b.mesh.metadata.short_code.length - a.mesh.metadata.short_code.length,
    );
  }
  set_relief(side, peak) {
    if (!["beneath", "topside"].includes(side) || !Number.isFinite(peak))
      throw Error("Invalid flight relief");
    const { low, high } = this.range;
    const scale = peak / Math.max(0.02, high - low);
    this.relief.set(
      side === "beneath" ? -scale : scale,
      (side === "beneath" ? high : -low) * scale,
    );
  }
  update(state) {
    for (const { mesh, topology, borders } of this.patches)
      flight_bounds(mesh.metadata.bounds, topology.mirror_y, state, borders);
  }
  // Complex-plane input. Result is elevation in flight altitudes, or no contact.
  height_at(re, im) {
    for (const { mesh, topology } of this.patches) {
      const { left, right, top, bottom } = mesh.metadata.bounds;
      const n = flight_sample(
        mesh.heights,
        topology,
        (re - left) / (right - left),
        (top - (topology.mirror_y ? -im : im)) / (top - bottom),
      );
      if (n !== null) return n * this.relief.x + this.relief.y;
    }
    return null;
  }
  dispose() {
    const textures = new Set();
    for (const { object } of this.patches) {
      textures.add(object.material.uniforms.colors.value);
      object.geometry.dispose();
      object.material.dispose();
    }
    for (const texture of textures) texture.dispose();
    this.group.clear();
    this.patches = [];
  }
}
