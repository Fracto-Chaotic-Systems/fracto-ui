// contributors: OpenAI Codex (GPT-6) (worker timing).
import {
  cached_mesh,
  mesh_cache_key,
  mesh_storage,
} from "./MeshFlightCache.js";
import { flight_relief, flight_stride } from "./MeshFlightRelief.js";
import { decode_flight_mesh } from "./MeshFlightDecode.js";
import { read_prepared, save_prepared } from "./MeshFlightPrepared.js";
import { stored_digest } from "../../assets/WindowMeshReader.js";
import { terrain_pixels_v2 } from "@fracto/sdk/terrain/TonePixels.js";

// Probe IndexedDB concurrently, but keep only one inflating mesh per worker.
let available = Promise.resolve();
self.onmessage = async ({ data: { record, bytes, id, lookup, persist } }) => {
  const code = record.short_code;
  try {
    let decodeMs, lookupMs, prepared;
    const accelerate = persist && !!globalThis.crypto?.subtle;
    const lookupStart = lookup && performance.now();
    const decode = (buffer, identity) => {
      if (lookup) lookupMs = performance.now() - lookupStart;
      const job = available.then(async () => {
        const start = performance.now();
        if (lookup && accelerate) prepared = await read_prepared(identity);
        if (prepared && stored_digest(buffer) !== identity.sha256)
          throw Error("Flight mesh changed");
        const result = prepared ?? (await decode_flight_mesh(buffer, identity));
        decodeMs = performance.now() - start;
        return result;
      });
      available = job.catch(() => {});
      return job;
    };
    const decoded = lookup
      ? await cached_mesh(record, decode)
      : await decode(bytes, record);
    if (!decoded) {
      self.postMessage({ id, code, miss: true });
      return;
    }
    if (persist && !lookup)
      void mesh_storage.save(mesh_cache_key(record), bytes);
    const start = performance.now();
    const { metadata, validity } = decoded;
    const relief =
      prepared?.relief ?? flight_relief(decoded, flight_stride(code));
    const fallback =
      prepared?.fallback ?? flight_relief(decoded, relief.stride * 2);
    const pixels = prepared?.pixels ?? terrain_pixels_v2(decoded);
    const mesh = { metadata, relief, fallback, validity, pixels };
    const reliefMs = performance.now() - start;
    if (!prepared && accelerate) void save_prepared(record, mesh);
    self.postMessage(
      {
        id,
        code,
        hit: !!lookup,
        decodeMs,
        lookupMs,
        reliefMs,
        preparedHit: !!prepared,
        mesh,
      },
      [
        ...new Set([
          relief.elevation.buffer,
          relief.masks.buffer,
          fallback.elevation.buffer,
          fallback.masks.buffer,
          validity.buffer,
          pixels.buffer,
        ]),
      ],
    );
  } catch {
    self.postMessage({ id, code, error: true });
  }
};
