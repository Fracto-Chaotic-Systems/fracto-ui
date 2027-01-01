import { compact_profile } from "../../assets/WindowMeshReader.js";
import { bounds_from_short_code } from "@fracto/sdk/utils/TileBounds.js";
import { same_inventory_revision } from "@fracto/sdk/terrain/Revision.js";
import { flight_stride } from "./MeshFlightRelief.js";
import { mesh_flight_camera } from "./MeshFlightCamera.js";

export function horizon_peak(degrees) {
  return (
    1 + 2 * Math.tan((Math.max(-25, Math.min(30, degrees)) * Math.PI) / 180)
  );
}

export const FLIGHT_BUDGETS = [500000, 750000, 1000000, 1500000, 2000000];
const triangles = (code) => 2 * (256 / flight_stride(code)) ** 2;

// Request at most 4x4 parents with their available child quartets.
// Keep the whole-world seed immutable for inventory polling.
export async function flight_block(api, catalog, prefix, signal) {
  const { left, right, top, bottom } = bounds_from_short_code(prefix);
  const plan = await api.mesh_terrain({
    focal_point_x: (left + right) / 2,
    focal_point_y: (top + bottom) / 2,
    scope: right - left,
    aspect_ratio: 1,
    minimum_resolution: 1024,
  }, { signal, cache: "no-store" });
  const { namespace, profile, inventory_epoch } = catalog.plan;
  if (profile.version !== 3 || plan.boundary_policy !== "neighbor-halo-v1" ||
      !Number.isSafeInteger(plan.inventory_revision) ||
      plan.inventory_revision < catalog.plan.inventory_revision ||
      !same_inventory_revision(plan, {
        namespace, profile, inventory_epoch, revision: plan.inventory_revision,
      })) throw Error("Flight block inventory changed");
  const records = new Map();
  if (plan.level !== prefix.length + 2) return records;
  for (const { parent_short_code: parent, children } of plan.refinements) {
    if (!parent.startsWith(prefix) || parent.length !== plan.level) continue;
    for (const { short_code, sha256 } of children) {
      if (short_code.slice(0, -1) !== parent || !/^[01][0-3]{5,9}$/.test(short_code) ||
          !/^[a-f0-9]{64}$/.test(sha256)) throw Error("Invalid flight block");
      records.set(short_code, { short_code, sha256, namespace, profile: compact_profile(profile) });
    }
  }
  return records;
}

export function flight_record(catalog, code) {
  if (catalog.focus?.has(code)) return catalog.focus.get(code);
  if (catalog.layers?.has(code)) return catalog.layers.get(code);
  return code.length <= 5 ? catalog.records.get(code)
    : catalog.blocks?.get(code.slice(0, -3))?.get(code);
}

// Two small whole-world plans seed levels 3–5.
export async function flight_catalog(api, signal) {
  const options = { signal, cache: "no-store" };
  const [inventory, ...plans] = await Promise.all([
    api.mesh_inventory(options),
    ...[2048, 4096].map((minimum_resolution) =>
      api.mesh_terrain(
        {
          focal_point_x: 0,
          focal_point_y: 0,
          scope: 4,
          aspect_ratio: 1,
          minimum_resolution,
        },
        options,
      ),
    ),
  ]);
  // A publication may finish after the parallel inventory read. Confirm
  // newer plans against one fresh summary before accepting either plan.
  const summary = plans.some(p => p.inventory_revision > inventory.revision)
    ? await api.mesh_inventory(options)
    : inventory;
  if (
    !/^[0-9a-f]{32}$/.test(summary.namespace) ||
    !summary.inventory_epoch ||
    !Number.isSafeInteger(summary.revision)
  )
    throw Error("Invalid flight inventory");
  const profile = compact_profile(summary.profile);
  const records = new Map();
  function add(tile, level) {
    const { short_code: code, sha256 } = tile;
    if (
      !/^[01][0-3]{2,4}$/.test(code) ||
      code.length !== level ||
      typeof sha256 !== "string" ||
      !/^[0-9a-f]{64}$/.test(sha256) ||
      (records.has(code) && records.get(code).sha256 !== sha256)
    )
      throw Error("Invalid flight record");
    records.set(code, {
      short_code: code,
      profile,
      namespace: summary.namespace,
      // A v3 file is pinned by its compressed digest in the decode worker.
      // Sending the global revision would race every unrelated publication.
      ...(profile.version !== 3 && {
        inventory_epoch: summary.inventory_epoch,
        inventory_revision: summary.revision,
      }),
      sha256,
    });
  }
  for (const plan of plans) {
    if (
      plan.boundary_policy !== "neighbor-halo-v1" ||
      !(profile.version === 3
        ? Number.isSafeInteger(plan.inventory_revision) &&
          plan.inventory_revision >= 0 &&
          plan.inventory_revision <= summary.revision &&
          same_inventory_revision(plan, { ...summary, revision: plan.inventory_revision })
        : same_inventory_revision(plan, summary))
    )
      throw Error("Flight inventory changed");
    if (![3, 4, 5].includes(plan.level)) continue;
    for (const tile of plan.tiles) add(tile, plan.level);
    if (plan.level < 5)
      for (const group of plan.refinements)
        for (const tile of group.children) add(tile, plan.level + 1);
  }
  const roots = [...records.keys()].filter((c) => c.length === 3).sort();
  if (!roots.length) throw Error("No flight roots");
  const levels = summary.levels?.filter(row => row.ready > 0).map(row => row.level);
  return { records, roots, levels, blocks: new Map(), plan: plans[0], revision: summary.revision };
}

const bounds = new Map();
export function distance(code, mirror, state, planes, haze, vertical) {
  if (!bounds.has(code)) {
    if (bounds.size >= 4096) bounds.clear();
    bounds.set(code, bounds_from_short_code(code));
  }
  const { left, right, top, bottom } = bounds.get(code);
  const x = (left + right) / 2 - state.position_re,
    z = state.position_im - ((mirror ? -1 : 1) * (top + bottom)) / 2;
  const r = (right - left) / 2,
    h = state.altitude_world;
  // Conservative vertical range for both relief signs, including the highest horizon setting.
  for (const [a, b, c] of planes)
    if (
      a * x +
        c * z +
        r * (Math.abs(a) + Math.abs(c)) +
        vertical * h * Math.abs(b) <
      0
    )
      return Infinity;
  const d = Math.hypot(
    Math.max(0, Math.abs(x) - r),
    Math.max(0, Math.abs(z) - r),
    h,
  );
  return d * d * haze > 7 * h * h ? Infinity : d;
}

export function flight_view(state, width, height) {
  const { forward, up, right } = mesh_flight_camera(state);
  const tan = Math.tan(Math.PI / 6),
    focal = height / (2 * tan);
  const planes = [forward];
  for (const sign of [-1, 1])
    for (const axis of [right, up])
      planes.push(
        axis.map(
          (v, i) =>
            sign * v + forward[i] * tan * (axis === up ? 1 : width / height),
        ),
      );
  return { planes, focal };
}

export function visible_in_flight(code, state, planes, haze, vertical) {
  return [false, true].some(m => Number.isFinite(distance(code, m, state, planes, haze, vertical)));
}

export function select_flight(
  catalog,
  resident,
  state,
  { width, height, haze = 0, budget, mode = "auto", vertical = 1.25, refinement = 1 },
  previous = new Set(),
) {
  const { records, roots, blocks } = catalog;
  const limit = budget == null ? Infinity : Math.min(2000000, Math.max(500000, budget));
  const deepest = budget && catalog.plan?.profile.version === 3 ? 10 : 5;
  const discover = new Set();
  let reserved = 2; // reference grid
  const { planes, focal } = flight_view(state, width, height);
  const wanted = new Map(),
    placements = [],
    split = new Set(),
    candidates = [];
  function request(code, d) {
    wanted.set(code, Math.min(wanted.get(code) ?? Infinity, d));
  }
  function visit(code, mirror_y) {
    const d = distance(code, mirror_y, state, planes, haze, vertical);
    if (!Number.isFinite(d)) return;
    const key = code + (mirror_y ? "S" : "N"),
      level = code.length;
    const pixels = (focal * 2 ** (2 - level)) / 256 / d;
    const patch = { code, mirror_y };
    placements.push(patch);
    const priority = pixels * (budget ? flight_stride(code) : 1);
    if (level >= deepest || mode !== "auto" ||
        priority < refinement * (previous.has(key) ? 0.85 : 1.05)) return;
    const children = [0, 1, 2, 3].map((i) => code + i);
    if (level < 5 && !children.every((c) => records.has(c))) return;
    candidates.push({ key, children, d, patch, priority });
  }
  const base =
    mode === "4" ? [...records.keys()].filter((c) => c.length === 4) : roots;
  for (const code of base) {
    const near = Math.min(
      ...[false, true].map((m) =>
        distance(code, m, state, planes, haze, vertical),
      ),
    );
    if (code.length === 3 || Number.isFinite(near))
      request(code, near);
    if (resident.has(code)) for (const m of [false, true]) visit(code, m);
  }
  for (const { code } of placements) reserved += triangles(code);
  // Reserve space for the closest direct reads first, including reflections.
  // Roots still fit even at the minimum budget. A missing file costs no draw.
  const focus = [];
  const urgent = new Set();
  const progressive = mode === "auto" && budget && catalog.layers?.size;
  if ((catalog.focus || progressive) && mode === "auto" && budget) {
    const nearby = (tiles) => {
      const patches = [];
      for (const [code, record] of tiles ?? []) {
        for (const mirror_y of [false,true]) {
          if (!Number.isFinite(distance(code, mirror_y, state, planes, haze, vertical))) continue;
          const score = Math.hypot(record.x-state.position_re,
            (mirror_y ? -record.y : record.y)-state.position_im);
          patches.push({code, mirror_y, score});
        }
      }
      return patches.sort((a,b) => a.code.length-b.code.length || a.score-b.score);
    };
    // Keep immediate detail, reserve broad coverage, then refine the view.
    const fine = nearby(catalog.focus).slice(0,12);
    const order = [...fine.slice(0,3), ...nearby(catalog.layers), ...fine.slice(3)];
    for (const {code,mirror_y} of order) {
      if (reserved + triangles(code) > limit) continue;
      reserved += triangles(code);
      focus.push({code,mirror_y});
      request(code,0);
      if (!progressive || focus.length <= 3 && !catalog.layers.has(code)) urgent.add(code);
    }
  }
  // Pin the lap inside the ordinary resident budget. These are requests
  // only: off-screen tiles never enter placements or cost draw triangles.
  const ahead = new Map();
  if (progressive) {
    const parents = [...catalog.layers.keys()].sort((a,b) => a.length - b.length);
    for (const code of parents) {
      ahead.set(code, ahead.size);
      request(code, Infinity);
    }
  }
  if (mode === "auto" && budget && catalog.route) {
    for (const code of catalog.route) {
      if (!wanted.has(code) && wanted.size >= roots.length + 176) break;
      if (!wanted.has(code) || progressive && !urgent.has(code)) ahead.set(code, ahead.size);
      request(code, Infinity);
    }
  }
  // Reserve full-detail costs even during governor downshifts. Charge both
  // hemispheres, but download each file only once. Keep ancestors resident.
  let legacyFine = 0;
  while (candidates.length) {
    candidates.sort((a, b) => b.priority - a.priority);
    const { key, children, d, patch } = candidates.shift();
    const { code, mirror_y } = patch;
    if (!budget && code.length === 4 && ++legacyFine > 12) continue;
    const visible = children.filter((child) =>
      Number.isFinite(distance(child, mirror_y, state, planes, haze, vertical)));
    if (!visible.length) continue;
    const extra = Math.max(0, visible.length * triangles(children[0]) - triangles(code));
    if (reserved + extra > limit ||
        wanted.size + children.filter((c) => !wanted.has(c)).length > roots.length + 176)
      continue;
    if (code.length >= 5) {
      const prefix = code.slice(0, -2);
      if (!blocks.has(prefix)) {
        discover.add(prefix);
        continue;
      }
      const block = blocks.get(prefix);
      blocks.delete(prefix);
      blocks.set(prefix, block);
      if (!children.every((child) => block.has(child))) continue;
    }
    reserved += extra;
    split.add(key);
    for (const child of children) request(child, d);
    if (!children.every((c) => resident.has(c))) continue;
    placements.splice(placements.indexOf(patch), 1);
    for (const child of visible) visit(child, mirror_y);
  }
  // Direct reads may arrive before any ancestor. Clip only resident patches
  // from coarser surfaces, and defer to normal traversal once it catches up.
  // Coarse to fine lets each child clip its closest resident ancestor.
  for (const patch of focus.sort((a,b) => a.code.length - b.code.length)) {
    if (!resident.has(patch.code)) continue;
    const sameSide = p => p.mirror_y === patch.mirror_y;
    if (placements.some(p=>sameSide(p) && p.code.startsWith(patch.code))) continue;
    const parent = placements.find(p=>sameSide(p) && patch.code.startsWith(p.code));
    if (parent?.cutouts?.length >= 12) continue;
    if (parent) (parent.cutouts ??= []).push(patch.code);
    placements.unshift(patch);
  }
  // The nearest detail leads. Fill the parent layers before the rest of
  // the fine lap, keeping the manifest order within each priority group.
  const priority = code => {
    if (urgent.has(code)) return 0;
    if (progressive && catalog.layers.has(code)) return 1;
    if (code.length === 3 && Number.isFinite(wanted.get(code))) return 2;
    if (progressive && wanted.get(code) === 0) return 2;
    if (ahead.has(code)) return 3;
    return 4;
  };
  const queue = [...wanted.keys()]
    .filter((c) => !resident.has(c))
    .sort((a, b) => priority(a) - priority(b) ||
      (ahead.get(a) ?? 0) - (ahead.get(b) ?? 0) ||
      wanted.get(a) - wanted.get(b) || a.length - b.length);
  return { placements, split, wanted, queue, discover };
}
