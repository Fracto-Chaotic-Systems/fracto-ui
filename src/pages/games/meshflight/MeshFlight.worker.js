import { flight_relief, flight_stride } from "./MeshFlightRelief.js";
import { decode_flight_mesh } from "./MeshFlightDecode.js";
import { terrain_pixels_v2 } from "@fracto/sdk/terrain/TonePixels.js";

self.onmessage = async ({ data: { record, bytes, id, tones } }) => {
  const code = record.short_code;
  try {
    if (tones && record.profile?.version !== 2)
      throw Error("Preview requires v2");
    const decoded = await decode_flight_mesh(bytes, record);
    const { metadata, validity } = decoded;
    const relief = flight_relief(decoded, flight_stride(code));
    const fallback = flight_relief(decoded, relief.stride * 2);
    const pixels = terrain_pixels_v2(
      tones ? { patterns: decoded.patterns, tones } : decoded,
    );
    self.postMessage(
      { id, code, mesh: { metadata, relief, fallback, validity, pixels } },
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
