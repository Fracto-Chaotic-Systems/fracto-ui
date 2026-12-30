/**
 * Rougher versions of the kit's meshes, from 0 (all there is) to 4 (a figure far away). They are
 * worked out once for a kit, a little at a time, and serve every docent (`KitSimplify.js`).
 * Which docent is drawn at which level: `CrowdDetail.js`.
 */
import * as THREE from "three";
import { dense_change } from "./KitFile.js";
import { simplify } from "./KitSimplify.js";

/** By how much a docent of a level differs from the full one, in metres, about. */
export const LEVEL_ERRORS = [0, 0.001, 0.003, 0.008, 0.018];
export const COARSEST = LEVEL_ERRORS.length - 1;

const LIMIT = [0, 0.002, 0.006, 0.014, 0.03]; // no single change larger than this
// Triangles of each part at levels 1 to 4; 0: the part is not drawn. Numbers, not shares of the
// model: however fine it is made, a crowd costs the same, and only who stands near shows it.
const COUNTS = {
  body: [17_400, 6_600, 2_300, 830],
  eyes: [1_060, 530, 210, 75],
  teeth: [2_850, 850, 285, 0],
  tongue: [225, 0, 0, 0],
  bodice: [12_200, 3_500, 1_310, 580],
  // what is narrow tears if it loses as many as the rest
  skirt: [5_900, 2_400, 1_200, 635],
  sash: [2_440, 1_220, 680, 390],
  capri: [1_270, 815, 545, 360],
};
const OTHER = [5_000, 1_500, 600, 250];
/** Head hair: at most so many strands, and one of so many rings along each. A strand is
 * widest in its middle, so a ring is needed there. */
export const HAIR = [
  { strands: Infinity, rings: 1 },
  { strands: 1_100, rings: 2 },
  { strands: 600, rings: 3 },
  { strands: 350, rings: 4 },
  { strands: 200, rings: 4 },
];
/** Lashes, brows, hair on the skin: what part of them. */
export const FINE = {
  lashes: [1, 0.5, 0, 0, 0],
  eyebrows: [1, 0.6, 0.25, 0, 0],
  strands: [1, 0.35, 0, 0, 0],
  caruncles: [1, 1, 1, 0, 0],
};
/** How often the hair is worked out anew: every so many frames. */
export const HAIR_EVERY = [1, 1, 2, 4, 6];

/** A face counts more than a knee: where its shapes move the skin, and above all at the lids. */
function weights_of(kit, part) {
  const { count, morphs } = part,
    out = new Float32Array(count).fill(1),
    moved = new Float32Array(count);
  let most = 0;
  for (const change of Object.values(morphs ?? {})) {
    const d = dense_change(change, count);
    for (let i = 0; i < count; i++) {
      const by = Math.hypot(d[i * 3], d[i * 3 + 1], d[i * 3 + 2]);
      if (by > moved[i]) moved[i] = by;
      if (by > most) most = by;
    }
  }
  if (most) for (let i = 0; i < count; i++) out[i] += 14 * (moved[i] / most);
  for (const i of Object.values(kit.lash_lines ?? {}).flat()) out[i] = 60;
  return out;
}

/** What is half as light as the outside of a cloth, or darker, is its lining (`shade`). */
const lining_below = (shade) => shade.reduce((a, b) => Math.max(a, b), 0) * 0.6;

/**
 * Which places of a cloth are to stay, by a weight without end: the folds where its outside turns
 * to its lining. A trim is a ring of its own into which the cloth is put; drawn up by a
 * millimetre or two, the fold comes out of it, and one looks through between them.
 */
function folds_of({ count, index, source, masks }) {
  const shade = masks?.shade;
  if (!shade) return null;
  const half = lining_below(shade),
    out = new Float32Array(count).fill(1);
  for (let f = 0; f < index.length; f += 3) {
    const face = [0, 1, 2].map((k) => source[index[f + k]]),
      outer = face.filter((i) => shade[i] > half).length;
    if (outer % 3) for (const i of face) out[i] = Infinity;
  }
  return out;
}

/** The outside of cloth: its lining is painted darker (`shade`). */
function outside(part) {
  const shade = part.masks?.shade;
  if (!shade) return part.index;
  const half = lining_below(shade),
    out = [];
  for (let f = 0; f < part.index.length; f += 3) {
    const face = part.index.subarray(f, f + 3);
    if (Array.from(face).some((r) => shade[part.source[r]] > half))
      out.push(...face);
  }
  return Uint32Array.from(out);
}

const known = new WeakMap();
/**
 * `meshes`: [{ name, parts }] as they are put together. Returns { work(ms), ready, index(name,
 * level) }: `work` goes on for some milliseconds and says whether all is done.
 */
export function kit_detail(kit, meshes) {
  if (known.has(kit)) return known.get(kit);
  const levels = new Map(meshes.map(({ name }) => [name, []]));
  function* run() {
    for (const { name: mesh_name, parts } of meshes) {
      const found = parts.filter((part) => kit.parts[part]);
      if (!found.length || found.some((part) => kit.parts[part].root)) continue;
      const lists = [[], [], [], [], []];
      let base = 0;
      for (const name of found) {
        const part = kit.parts[name],
          total = part.index.length / 3,
          cloth = mesh_name === "cloth",
          counts = COUNTS[name] ?? OTHER,
          goal = (level) => ({
            count: Math.min(total, counts[level - 1]),
            error: LIMIT[level],
            loose: level > 1,
          });
        const add = (level, index) => {
          for (const r of index) lists[level].push(r + base);
        };
        const mesh = {
          position: part.position,
          source: part.source,
          weight: name === "body" ? weights_of(kit, part) : null,
        };
        const runs = cloth
          ? [
              [part.index, [1], folds_of(part)],
              [outside(part), [2, 3, 4], null], // the lining is not seen from afar
            ]
          : [[part.index, [1, 2, 3, 4], mesh.weight]];
        for (const [index, which, weight] of runs) {
          const made = yield* simplify(
            { ...mesh, index, weight },
            which.map(goal),
          );
          made.forEach((item, i) => {
            if (counts[which[i] - 1] > 0) add(which[i], item.index);
          });
        }
        base += part.source.length;
      }
      levels.set(
        mesh_name,
        lists.map((list, level) =>
          level && list.length
            ? new THREE.BufferAttribute(Uint32Array.from(list), 1)
            : null,
        ),
      );
    }
  }
  const running = run();
  const detail = {
    ready: false,
    work(ms = Infinity) {
      const until = performance.now() + ms;
      while (!detail.ready && performance.now() < until)
        detail.ready = !!running.next().done;
      return detail.ready;
    },
    /** Triangles of a mesh at a level, or null: do not draw it. */
    index: (name, level) => levels.get(name)?.[level] ?? null,
  };
  known.set(kit, detail);
  return detail;
}

/** Keeps a part of many equal pieces (hairs) of an index list, evenly spread. */
export function thinned(index, pieces, share) {
  const size = index.length / pieces,
    out = [];
  for (let i = 0; i < pieces; i++)
    if (Math.floor((i + 1) * share) > Math.floor(i * share))
      for (let k = 0; k < size; k++) out.push(index[i * size + k]);
  return Uint32Array.from(out);
}
