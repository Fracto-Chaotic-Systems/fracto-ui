import { flight_relief, join_flight_edges } from "./MeshFlightRelief.js";
import { compact_profile } from "../../assets/WindowMeshReader.js";
import * as THREE from "three";
import { terrain_pixels_v2 } from "@fracto/sdk/terrain/TonePixels.js";
import {
  flight_topology,
  flight_sample,
} from "@fracto/sdk/terrain/FlightSurface.js";
export { decode_flight_mesh } from "./MeshFlightDecode.js";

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
uniform vec3 relief;
attribute float elevation;
varying vec2 texel;
varying vec3 relative;
void main(){
  vec2 xz=mix(borders.xy,borders.zw,position.xz);
  float delta=elevation-0.5;
  float y=relief.z+min(delta,0.0)*relief.x+max(delta,0.0)*relief.y;
  texel=position.xz;
  relative=vec3(xz.x,y-1.,xz.y);
 gl_Position=projectionMatrix*viewMatrix*vec4(xz.x,y,xz.y,1.0);
}`;
const fragmentShader = `
uniform sampler2D colors;
uniform int cutoutCount;
uniform vec4 cutouts[12];
uniform float haze;
varying vec3 relative;
varying vec2 texel;
void main(){
  for(int i=0;i<cutoutCount;i++){
    vec4 r=cutouts[i];
    if(all(greaterThanEqual(texel,r.xy)) && all(lessThan(texel,r.zw))) discard;
  }
  gl_FragColor=texture2D(colors,texel+vec2(0.5/256.0));
  if(gl_FragColor.a<0.5)discard;
  #include <colorspace_fragment>
  gl_FragColor.rgb=mix(vec3(205.,220.,230.)/255.,gl_FragColor.rgb,exp(-haze*dot(relative,relative)));
}`;

function grid() {
  const vertices = new Float32Array(257 * 257 * 3);
  for (let i = 0; i < 257 * 257; i++) {
    vertices[3 * i] = (i % 257) / 256;
    vertices[3 * i + 2] = Math.floor(i / 257) / 256;
  }
  return new THREE.BufferAttribute(vertices, 3);
}

const sharedGrid = grid();
// A selection is replaced as a unit. No edge overlays or per-tile height scales.
export default class MeshFlightTerrain {
  group = new THREE.Group();
  haze = { value: 0 };
  relief = new THREE.Vector3();
  patches = [];
  detach = [];
  constructor({
    edges = new Map(),
    placements,
    side = "beneath",
    peak = 1,
    grey = 100,
    pattern = 100,
  }) {
    const levels = new Map(),
      files = new Map(),
      indices = new Map();

    for (const { mesh, stride = 1 } of placements) {
      const m = mesh.metadata,
        level = m.short_code.length;
      if (
        compact_profile(m.profile) !==
          compact_profile(placements[0].mesh.metadata.profile) ||
        !m.namespace ||
        m.namespace !== placements[0].mesh.metadata.namespace ||
        ![1, 2, 4, 8].includes(stride) ||
        (levels.has(level) && levels.get(level) !== stride)
      )
        throw Error("Incompatible flight selection");
      levels.set(level, stride);
    }
    this.set_relief(side, peak, grey, pattern);
    const position = sharedGrid;
    for (const { mesh, stride = 1, mirror_y = false } of placements) {
      if (!files.has(mesh)) {
        const texture = new THREE.DataTexture(
          mesh.pixels ?? terrain_pixels_v2(mesh),
          256,
          256,
          THREE.RGBAFormat,
        );
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.generateMipmaps = true;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.needsUpdate = true;
        const relief = mesh.relief ?? flight_relief(mesh, stride);
        if (relief.stride !== stride) throw Error("Incompatible flight stride");
        const prepare = (surface) => {
          const elevation = new THREE.BufferAttribute(surface.elevation, 1);
          this.detach.push(
            join_flight_edges(edges, { ...mesh, relief: surface }, elevation),
          );
          return { elevation, stride: surface.stride };
        };
        files.set(mesh, {
          texture,
          fine: prepare(relief),
          coarse: mesh.fallback && prepare(mesh.fallback),
        });
      }
      const { texture, fine, coarse } = files.get(mesh);
      const build = (surface) => {
        const topology = flight_topology(mesh, surface.stride, mirror_y);
        if (!indices.has(topology))
          indices.set(topology, new THREE.BufferAttribute(topology.indices, 1));
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", position);
        geometry.setAttribute("elevation", surface.elevation);
        geometry.setIndex(indices.get(topology));
        return { geometry, topology };
      };
      const full = build(fine),
        fallback = coarse && build(coarse);
      const { geometry, topology } = full;
      const borders = new THREE.Vector4();
      const material = new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: {
          borders: { value: borders },
          relief: { value: this.relief },
          colors: { value: texture },
          cutoutCount: { value: 0 },
          cutouts: { value: new Float32Array(12 * 4) },
          haze: this.haze,
        },
      });
      const object = new THREE.Mesh(geometry, material);
      object.frustumCulled = false;
      this.group.add(object);
      this.patches.push({ mesh, topology, borders, object, full, fallback });
    }
    this.patches.sort(
      (a, b) =>
        b.mesh.metadata.short_code.length - a.mesh.metadata.short_code.length,
    );
  }
  // UV coordinates follow the stored northern tile on both hemispheres.
  set_cutouts(mirror, codes = []) {
    const { object, mesh } = this.patches[Number(mirror)];
    const { cutouts, cutoutCount } = object.material.uniforms;
    cutoutCount.value = codes.length;
    codes.forEach((code, index) => {
      let x = 0,
        y = 0,
        size = 1;
      for (const digit of code.slice(mesh.metadata.short_code.length)) {
        size /= 2;
        if (digit & 1) x += size;
        if (digit & 2) y += size;
      }
      cutouts.value.set([x, y, x + size, y + size], index * 4);
    });
  }
  // Switch both hemispheres and contact queries in one selection pass.
  set_detail(fine) {
    for (const patch of this.patches) {
      const next = fine || !patch.fallback ? patch.full : patch.fallback;
      patch.topology = next.topology;
      patch.object.geometry = next.geometry;
    }
  }
  set_relief(side, peak, grey = 100, pattern = 100) {
    if (!["beneath", "topside"].includes(side) || !Number.isFinite(peak))
      throw Error("Invalid flight relief");
    const scale = (side === "beneath" ? -peak : peak) / 100;
    this.relief.set(pattern * scale, grey * scale, peak / 2);
  }
  update(state, haze = 0) {
    this.haze.value = haze;
    for (const { mesh, topology, borders } of this.patches)
      flight_bounds(mesh.metadata.bounds, topology.mirror_y, state, borders);
  }
  // Complex-plane input. Result is elevation in flight altitudes, or no contact.
  height_at(re, im) {
    for (const { mesh, topology, object } of this.patches) {
      const { left, right, top, bottom } = mesh.metadata.bounds;
      if (!object.visible) continue;
      const n = flight_sample(
        object.geometry.attributes.elevation.array,
        topology,
        (re - left) / (right - left),
        (top - (topology.mirror_y ? -im : im)) / (top - bottom),
      );
      // Every triangle is on one side of the shore or exactly level,
      // so this piecewise linear transform commutes with interpolation.
      if (n !== null)
        return (
          this.relief.z + (n - 0.5) * (n < 0.5 ? this.relief.x : this.relief.y)
        );
    }
    return null;
  }
  dispose() {
    for (const detach of this.detach) detach();
    this.detach = [];
    const textures = new Set();
    for (const { object, full, fallback } of this.patches) {
      textures.add(object.material.uniforms.colors.value);
      full.geometry.dispose();
      fallback?.geometry.dispose();
      object.material.dispose();
    }
    for (const texture of textures) texture.dispose();
    this.group.clear();
    this.patches = [];
  }
}
