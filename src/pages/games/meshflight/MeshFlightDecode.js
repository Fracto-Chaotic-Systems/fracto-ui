import { sha256 } from "@noble/hashes/sha2.js";
import { decode_terrain_gzip_v2 } from "@fracto/sdk/terrain/MeshV2.js";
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
