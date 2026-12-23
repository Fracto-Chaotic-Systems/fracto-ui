import { flight_relief, flight_stride } from "./MeshFlightRelief.js";
import { decode_flight_mesh } from "./MeshFlightDecode.js";
import { terrain_pixels_v2 } from "@fracto/sdk/terrain/TonePixels.js";

self.onmessage = async ({ data: { record, bytes, id } }) => {
  const code = record.short_code;
  try {
    const decoded = await decode_flight_mesh(bytes, record);
    const { metadata, validity } = decoded;
    const relief = flight_relief(decoded, flight_stride(code));
    const pixels = terrain_pixels_v2(decoded);
    self.postMessage(
      { id, code, mesh: { metadata, relief, validity, pixels } },
      [
        ...new Set([
          relief.elevation.buffer,
          relief.masks.buffer,
          validity.buffer,
          pixels.buffer,
        ]),
      ],
    );
  } catch {
    self.postMessage({ id, code, error: true });
  }
};
