import {
  TERRAIN_MESH_PROFILE_V2 as v2,
  resolve_terrain_profile,
} from "@fracto/sdk/terrain/Profile.js";
import { decode_terrain_gzip_v3 } from "@fracto/sdk/terrain/MeshV3.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { decode_terrain_gzip_v2 } from "@fracto/sdk/terrain/MeshV2.js";
import { derive_terrain_geometry_v2 } from "@fracto/sdk/terrain/GeometryV2.js";

// Lab workers may run on plain HTTP, where Web Crypto is unavailable.
export function stored_digest(compressed) {
  return Array.from(sha256(new Uint8Array(compressed)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export function compact_profile(profile) {
  let p;
  try {
    p = resolve_terrain_profile(profile);
  } catch {
    throw Error("Incompatible terrain profile");
  }
  if (p.version < 2) throw Error("Expected compact mesh profile");
  return p;
}
export function decode_window(bytes, profile) {
  return (
    compact_profile(profile) === v2
      ? decode_terrain_gzip_v2
      : decode_terrain_gzip_v3
  )(bytes, sha256);
}
export async function decode_render_mesh(bytes, profile) {
  const mesh = await decode_window(bytes, profile);
  return { ...mesh, ...derive_terrain_geometry_v2(mesh) };
}

export const decode_render_mesh_v2 = (bytes) => decode_render_mesh(bytes, v2);
