import { build_browser_mesh } from "@fracto/sdk/terrain/BrowserMesh.js";
import { sha256 } from "@noble/hashes/sha2.js";

// Pure JavaScript hashing works in module workers on plain HTTP lab origins.
self.onmessage = async ({ data: { id, tile, metadata, preview } }) => {
  try {
    const result = await build_browser_mesh(tile, metadata, {
      preview,
      digest: sha256,
    });
    const transfer = [result.compressed];
    if (result.geometry) {
      const { positions, uvs, indices } = result.geometry;
      transfer.push(positions.buffer, uvs.buffer, indices.buffer);
      if (result.geometry.tones)
        transfer.push(
          result.geometry.tones.buffer,
          result.geometry.patterns.buffer,
        );
    }
    self.postMessage({ id, ...result }, transfer);
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
