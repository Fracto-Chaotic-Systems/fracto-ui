import { build_browser_mesh, digest_block_sources } from "@fracto/sdk/terrain/BrowserMesh.js";
import { sha256 } from "@noble/hashes/sha2.js";

// Retain decoded samples in the worker. Send only the content identities back.
const cache = new Map();
// Pure JavaScript hashing works in module workers on plain HTTP lab origins.
self.onmessage = async ({
  data: { id, tile, metadata, preview, pipeline, unseen, source_generation },
}) => {
  try {
    if (unseen) {
      const digests = await digest_block_sources(
        unseen,
        source_generation,
        sha256,
      );
      self.postMessage({ id, digests });
      return;
    }
    const started = pipeline ? globalThis.performance?.now() : undefined;
    const result = await build_browser_mesh(tile, metadata, {
      preview,
      workCache: pipeline ? cache : undefined,
      digest: sha256,
    });
    if (pipeline) {
      if (started !== undefined) result.buildMs = performance.now() - started;
      result.cached = Array.from(
        cache,
        ([code, { namespace, source_generation, source_sha256 }]) => [
          code,
          { namespace, source_generation, source_sha256 },
        ],
      );
    }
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
