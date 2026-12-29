/**
 * Reads a character kit (kit.json + kit.bin, schema fracto-character-kit/1):
 * one reference body for a species and what every gene does to it.
 * Numbers are in Blender's axes (x left, -y front, z up) and metres.
 */
import { prepare_sash } from "./KitSash.js";
import { bend_teeth } from "./KitTeeth.js";

const TYPES = {
  f32: Float32Array,
  i16: Int16Array,
  u16: Uint16Array,
  u8: Uint8Array,
  u32: Uint32Array,
};
export const KIT_SCHEMA = "fracto-character-kit/1";

export async function gunzip(bytes) {
  const head = new Uint8Array(bytes, 0, 2);
  // A server may already have unpacked it on the way.
  if (head[0] !== 0x1f || head[1] !== 0x8b) return bytes;
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).arrayBuffer();
}

/** A numbers block: [offset, count, type, scale?] as a typed array, scaled to floats. */
export function read_block(buffer, [offset, count, type, scale]) {
  const raw = new TYPES[type](buffer, offset, count);
  if (scale === undefined) return raw;
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) out[i] = raw[i] * scale;
  return out;
}

const read_change = (buffer, change) => ({
  i: change.i ? read_block(buffer, change.i) : null,
  d: read_block(buffer, change.d),
});

/** Adds `weight` times a (sparse) change of `size` numbers per item. */
export function add_change(target, { i, d }, weight, size = 3) {
  if (!i) for (let k = 0; k < d.length; k++) target[k] += d[k] * weight;
  else
    for (let n = 0; n < i.length; n++)
      for (let c = 0; c < size; c++)
        target[i[n] * size + c] += d[n * size + c] * weight;
}

const dense_cache = new WeakMap();
/** A change as one full list, whether the kit holds it sparse or not. */
export function dense_change(change, count) {
  if (!change.i) return change.d;
  if (!dense_cache.has(change)) {
    const out = new Float32Array(count * 3);
    add_change(out, change, 1);
    dense_cache.set(change, out);
  }
  return dense_cache.get(change);
}

const map_values = (object, change) =>
  Object.fromEntries(
    Object.entries(object ?? {}).map(([key, value]) => [key, change(value)]),
  );

export function open_kit(doc, buffer) {
  if (doc?.schema !== KIT_SCHEMA) throw new Error("kit_schema");
  const parts = map_values(doc.parts, (part) => ({
    ...part,
    ...Object.fromEntries(
      [
        "position",
        "source",
        "index",
        "uv",
        "root",
        "joints",
        "weights",
        "template",
      ]
        .filter((key) => part[key])
        .map((key) => [key, read_block(buffer, part[key])]),
    ),
    masks: map_values(part.masks, (mask) => read_block(buffer, mask)),
    ...(part.ground
      ? { ground: dense_change(read_change(buffer, part.ground), part.count) }
      : {}),
    morphs: map_values(part.morphs, (morph) => read_change(buffer, morph)),
  }));
  const changes = map_values(doc.changes, (samples) =>
    samples.map((sample) => ({
      value: sample.value,
      parts: map_values(sample.parts, (item) => read_change(buffer, item)),
      uv: map_values(sample.uv, (item) => read_change(buffer, item)),
      gain: sample.gain ? read_change(buffer, sample.gain) : null,
      ground: sample.ground ? read_change(buffer, sample.ground) : null,
      joints: sample.joints ? read_change(buffer, sample.joints) : null,
    })),
  );
  const hands = doc.hands && {
    ...doc.hands,
    sides: map_values(doc.hands.sides, (hand) => ({
      ...hand,
      ...map_values(
        {
          points: hand.points,
          place: hand.place,
          broad: hand.broad,
          much: hand.much,
        },
        (block) => read_block(buffer, block),
      ),
    })),
  };
  const kit = prepare_sash({
    ...doc,
    hands,
    parts,
    changes,
    gene: Object.fromEntries(doc.genes.map((gene) => [gene.name, gene])),
    joint: Object.fromEntries(doc.skeleton.map((item, i) => [item.name, i])),
  });
  return bend_teeth(kit);
}

export async function load_kit(file_url, request = fetch) {
  const get = async (name) => {
    const response = await request(file_url(name), { credentials: "include" });
    if (!response.ok) throw new Error("kit_unavailable");
    return response;
  };
  const [doc, bytes] = await Promise.all([
    get("kit.json").then((response) => response.json()),
    get("kit.bin").then((response) => response.arrayBuffer()),
  ]);
  return open_kit(doc, await gunzip(bytes));
}
