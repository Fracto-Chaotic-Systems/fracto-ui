import { plan_profile } from "@fracto/sdk/terrain/Profile.js";
import { TERRAIN_HEIGHT_SCOPE_RATIO } from "../assets/SimulatorTerrainData.js";

import { terrain_pixels_v2 } from "@fracto/sdk/terrain/TonePixels.js";
import {
  decode_render_mesh,
  stored_digest,
} from "../assets/WindowMeshReader.js";

export async function decode_preview_mesh(bytes, policy, expected) {
  if (!expected?.profile)
    throw Object.assign(Error("Missing preview identity"), { code: "MESH_STALE" });
  plan_profile({ profile: expected.profile, boundary_policy: policy });
  if (stored_digest(bytes) !== expected?.sha256)
    throw Error("Preview mesh changed");
  const mesh = await decode_render_mesh(bytes, expected.profile);
  if (
    mesh.metadata.namespace !== expected.namespace ||
    mesh.metadata.short_code !== expected.short_code
  )
    throw Error("Preview identity changed");
  return mesh;
}

/** One palette pass supplies both the source image and the mesh texture. */
export function paint_preview_tile(mesh, canvas) {
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(256, 256);
  image.data.set(terrain_pixels_v2(mesh));
  ctx.putImageData(image, 0, 0);
}

/** Tile-local XZ becomes centered, with the simulator's navigator-scope / 25 relief. */
export function preview_positions(mesh, scope, multiplier = 1) {
  const tile_scope = mesh.metadata.bounds.right - mesh.metadata.bounds.left;
  if (!(tile_scope > 0) || !(scope > 0))
    throw new Error("Invalid preview scope");
  const scale =
    ((scope * TERRAIN_HEIGHT_SCOPE_RATIO) / tile_scope) * multiplier;
  const positions = mesh.positions.slice();
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] -= 0.5;
    positions[i + 1] *= scale;
    positions[i + 2] -= 0.5;
  }
  return { positions, maximum_height: mesh.metadata.maximum_height * scale };
}
