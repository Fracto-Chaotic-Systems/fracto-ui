import { decode_window, stored_digest } from "../../assets/WindowMeshReader.js";

export async function decode_flight_mesh(
  bytes,
  { profile, namespace, short_code, sha256: expected },
) {
  if (stored_digest(bytes) !== expected) throw Error("Flight mesh changed");
  const mesh = await decode_window(bytes, profile);
  if (
    mesh.metadata.namespace !== namespace ||
    mesh.metadata.short_code !== short_code
  )
    throw Error("Flight mesh identity changed");
  return mesh;
}
