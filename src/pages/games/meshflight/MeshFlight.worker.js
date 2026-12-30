// contributors: OpenAI Codex (GPT-6) (worker timing).
import {
  cached_mesh,
  mesh_cache_key,
  mesh_storage,
} from "./MeshFlightCache.js";
import { flight_relief, flight_stride } from "./MeshFlightRelief.js";
import { decode_flight_mesh } from "./MeshFlightDecode.js";
import { terrain_pixels_v2 } from "@fracto/sdk/terrain/TonePixels.js";

self.onmessage = async ({
  data: { record, bytes, id, tones, lookup, persist },
}) => {
  const code = record.short_code;
  try {
    if (tones && record.profile?.version !== 2)
      throw Error("Preview requires v2");
    let decodeMs;
    const decode = async (buffer, identity) => {
      const start = performance.now();
      const result = await decode_flight_mesh(buffer, identity);
      decodeMs = performance.now() - start;
      return result;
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
    const relief = flight_relief(decoded, flight_stride(code));
    const fallback = flight_relief(decoded, relief.stride * 2);
    const pixels = terrain_pixels_v2(
      tones ? { patterns: decoded.patterns, tones } : decoded,
    );
    self.postMessage(
      {
        id,
        code,
        hit: !!lookup,
        decodeMs,
        reliefMs: performance.now() - start,
        mesh: { metadata, relief, fallback, validity, pixels },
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
