import { sha256 } from "@noble/hashes/sha2.js";
import { decode_terrain_gzip_v2 } from "@fracto/sdk/terrain/MeshV2.js";
import { derive_terrain_geometry_v2 } from "@fracto/sdk/terrain/GeometryV2.js";

// Lab workers may run on plain HTTP, where Web Crypto is unavailable.
export function stored_digest(compressed) {
  return Array.from(sha256(new Uint8Array(compressed)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function decode_render_mesh_v2(bytes) {
  const mesh = await decode_terrain_gzip_v2(bytes, sha256);
  return { ...mesh, ...derive_terrain_geometry_v2(mesh) };
}
