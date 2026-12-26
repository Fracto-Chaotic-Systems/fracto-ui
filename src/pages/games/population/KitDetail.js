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
// what is left at levels 1 to 4 of each part's triangles; 0: the part is not drawn
const SHARES = {
  body: [0.42, 0.16, 0.055, 0.02],
  eyes: [1, 0.5, 0.2, 0.07],
  teeth: [0.4, 0.12, 0.04, 0],
  tongue: [0.5, 0, 0, 0],
  // what is narrow or has few triangles to begin with tears if it loses as many
  skirt: [0.42, 0.17, 0.085, 0.045],
  sash: [0.5, 0.25, 0.14, 0.08],
  capri: [0.7, 0.45, 0.3, 0.2],
};
const CLOTH = [0.42, 0.12, 0.045, 0.02];
/** Head hair: strands, and rings along each; lashes, brows, hair on the skin: what part of them. */
export const HAIR = [
  { strands: 1, rings: 1 },
  { strands: 0.6, rings: 2 },
  { strands: 0.3, rings: 4 },
  { strands: 0.15, rings: 8 },
  { strands: 0.08, rings: 8 },
];
export const FINE = {
  lashes: [1, 0.5, 0, 0, 0],
  eyebrows: [1, 0.6, 0.25, 0, 0],
  strands: [1, 0.35, 0, 0, 0],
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

/** The outside of cloth: its lining is painted darker (`shade`). */
function outside(part) {
  const shade = part.masks?.shade;
  if (!shade) return part.index;
  const half = shade.reduce((a, b) => Math.max(a, b), 0) * 0.6,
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
          shares = SHARES[name] ?? CLOTH,
          goal = (level) => ({
            count: Math.round(total * shares[level - 1]),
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
              [part.index, [1]],
              [outside(part), [2, 3, 4]], // the lining is not seen from afar,
            ]
          : [[part.index, [1, 2, 3, 4]]];
        for (const [index, which] of runs) {
          const made = yield* simplify({ ...mesh, index }, which.map(goal));
          made.forEach((item, i) => {
            if (shares[which[i] - 1] > 0) add(which[i], item.index);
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
