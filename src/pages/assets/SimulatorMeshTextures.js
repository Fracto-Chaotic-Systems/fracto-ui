import { mesh_scope, plan_profile } from "@fracto/sdk/terrain/Profile.js";
import {
  terrain_palette,
  terrain_palette_mapper,
} from "@fracto/sdk/terrain/Palette.js";
import { terrain_pixels_v2 } from "@fracto/sdk/terrain/TonePixels.js";
import FractoCanvasBuffer from "@fracto/sdk/FractoCanvasBuffer.js";

/** Stable base-view tones and a small color cache keep local refinement from recoloring distant tiles. */
export default class SimulatorMeshTextures {
  cache = new Map();
  key_for(plan) {
    const base = plan.base_tiles || plan.tiles;
    return JSON.stringify([
      plan.region,
      mesh_scope(plan),
      base.map((tile) => [tile.short_code, tile.sha256, tile.instances]),
    ]);
  }
  prepare(entries, plan) {
    // GPU-only entries have no CPU samples to recolor. Their stored tones
    // remain valid even when another tile in the selection failed to load.
    if (plan_profile(plan).version >= 2) {
      const key = this.key_for(plan);
      if (key !== this.key) this.cache.clear();
      this.key = key;
      return key;
    }
    const base = plan.base_tiles || plan.tiles;
    const by_code = new Map(
      entries.map((entry) => [entry.tile.short_code, entry.mesh]),
    );
    const present = base.filter((tile) => by_code.has(tile.short_code));
    const key =
      this.key_for(plan) +
      (present.length === base.length
        ? ""
        : `|partial:${present.map((tile) => tile.short_code).join(",")}`);
    if (key === this.key) return key;
    this.mapper = terrain_palette_mapper(
      terrain_palette(
        base
          .filter((tile) => by_code.has(tile.short_code))
          .map((tile) => ({ tile, mesh: by_code.get(tile.short_code) })),
        plan.region,
      ),
    );
    this.key = key;
    this.cache.clear();
    return key;
  }
  pixels(mesh, key) {
    if (this.cache.has(key)) {
      const pixels = this.cache.get(key);
      this.cache.delete(key);
      this.cache.set(key, pixels);
      return pixels;
    }
    const pixels = mesh.tones
      ? terrain_pixels_v2(mesh)
      : this.legacy_pixels(mesh);
    this.cache.set(key, pixels);
    while (this.cache.size > 128)
      this.cache.delete(this.cache.keys().next().value);
    return pixels;
  }
  legacy_pixels(mesh) {
    const buffer = Array.from({ length: 256 }, (_, x) =>
      Array.from({ length: 256 }, (_, y) => {
        const index = y * 256 + x;
        return mesh.patterns[index] === -2147483648
          ? null
          : [mesh.patterns[index], mesh.iterations[index]];
      }),
    );
    const canvas = new OffscreenCanvas(256, 256),
      context = canvas.getContext("2d");
    FractoCanvasBuffer.buffer_to_canvas(
      buffer,
      context,
      1,
      false,
      null,
      this.mapper(mesh),
    );
    return context.getImageData(0, 0, 256, 256).data;
  }
}
