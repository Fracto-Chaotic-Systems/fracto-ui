// OpenAI Codex (GPT-6). Bump when relief, grid strides or tone mapping change.
import { mesh_cache_key, mesh_storage } from "./MeshFlightCache.js";
import { flight_stride } from "./MeshFlightRelief.js";

const revision = 1;
const limit = 1024 * 1024;
const digest = async (bytes) =>
  new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));

// Snapshot before the worker transfers its arrays. The digest covers the
// recipe, source identity, metadata and every byte used to construct terrain.
export async function save_prepared(record, mesh, storage = mesh_storage) {
  try {
    const key = mesh_cache_key(record);
    const { metadata, relief, fallback, validity, pixels } = mesh;
    const header = new TextEncoder().encode(
      JSON.stringify({ revision, key, metadata }),
    );
    const arrays = [
      relief.elevation,
      fallback.elevation,
      relief.masks,
      fallback.masks,
      validity,
      pixels,
    ];
    const start = Math.ceil((4 + header.length) / 4) * 4;
    const size = arrays.reduce((n, a) => n + a.byteLength, start);
    if (size > limit) return;
    const bytes = new Uint8Array(size);
    new DataView(bytes.buffer).setUint32(0, header.length);
    bytes.set(header, 4);
    let offset = start;
    for (const a of arrays) {
      bytes.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), offset);
      offset += a.byteLength;
    }
    await storage.prepared(key, {
      bytes,
      hash: await digest(bytes),
      time: Date.now(),
    });
  } catch {
    // Optional acceleration. Keep the verified compressed file on any failure.
  }
}

export async function read_prepared(record, storage = mesh_storage) {
  try {
    const key = mesh_cache_key(record);
    const entry = await storage.prepared(key);
    if (!entry) return null;
    const { bytes, hash } = entry;
    if (
      !(bytes instanceof Uint8Array) ||
      bytes.byteOffset ||
      bytes.length > limit ||
      !(await digest(bytes)).every((b, i) => b === hash[i])
    )
      return null;
    const length = new DataView(bytes.buffer).getUint32(0);
    const header = JSON.parse(
      new TextDecoder().decode(bytes.subarray(4, 4 + length)),
    );
    const { metadata } = header;
    if (
      header.revision !== revision ||
      JSON.stringify(header.key) !== JSON.stringify(key) ||
      metadata.short_code !== record.short_code ||
      metadata.namespace !== record.namespace
    )
      return null;
    let offset = Math.ceil((4 + length) / 4) * 4;
    const take = (Type, count) => {
      const view = new Type(bytes.buffer, offset, count);
      offset += view.byteLength;
      return view;
    };
    const stride = flight_stride(record.short_code);
    const relief = { stride, elevation: take(Float32Array, 257 ** 2) };
    const fallback = {
      stride: stride * 2,
      elevation: take(Float32Array, 257 ** 2),
    };
    for (const grid of [relief, fallback])
      grid.masks = take(Uint8Array, (256 / grid.stride + 1) ** 2);
    const validity = take(Uint8Array, 8257);
    const pixels = take(Uint8ClampedArray, 256 * 256 * 4);
    if (offset !== bytes.length) return null;
    return { metadata, relief, fallback, validity, pixels };
  } catch {
    return null;
  }
}
