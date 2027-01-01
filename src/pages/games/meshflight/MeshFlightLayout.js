// OpenAI Codex (GPT-6). A torch loop has one file set and one grid per budget.
import { compact_profile } from "../../assets/WindowMeshReader.js";
import { distance, flight_record, flight_view } from "./MeshFlightSelection.js";

export function layout_records(manifest, catalog) {
  const records = new Map();
  for (const code of manifest.codes) {
    const record = flight_record(catalog, code);
    if (record) records.set(code, record);
  }
  return records;
}

export function save_layout(manifest, catalog) {
  const { namespace, profile, inventory_epoch, inventory_revision } =
    catalog.plan;
  return {
    layout: JSON.stringify(manifest),
    plan: { namespace, profile, inventory_epoch, inventory_revision },
    revision: catalog.revision,
    files: [...layout_records(manifest, catalog)].map(([code, r]) => [
      code,
      r.sha256,
    ]),
  };
}

export function restore_layout(manifest, saved) {
  if (!saved || saved.layout !== JSON.stringify(manifest)) return null;
  try {
    const { plan, revision, files } = saved;
    if (
      !/^[a-f0-9]{32}$/.test(plan.namespace) ||
      !plan.inventory_epoch ||
      !Number.isSafeInteger(revision) ||
      !Number.isSafeInteger(plan.inventory_revision) ||
      plan.inventory_revision > revision ||
      !Array.isArray(files) ||
      files.length > manifest.codes.length
    )
      return null;
    const profile = compact_profile(plan.profile);
    const records = new Map();
    for (const [code, sha256] of files) {
      if (
        !manifest.codes.includes(code) ||
        records.has(code) ||
        !/^[a-f0-9]{64}$/.test(sha256)
      )
        return null;
      records.set(code, {
        short_code: code,
        namespace: plan.namespace,
        profile,
        sha256,
      });
    }
    const roots = [...records.keys()].filter((code) => code.length === 3);
    const route = manifest.layers
      .at(-1)
      .map(([code]) => code)
      .filter((code) => records.has(code));
    if (!roots.length) return null;
    return {
      plan,
      revision,
      records,
      roots,
      route,
      focus: records,
      blocks: new Map(),
    };
  } catch {
    return null;
  }
}

// Ownership belongs to the flight plan. Cache arrival order must never let
// a background mesh paint a rectangle reserved for a more detailed tile.
const layouts = new WeakMap();
function fixed_regions(manifest) {
  if (layouts.has(manifest)) return layouts.get(manifest);
  const cutouts = new Map();
  const { codes, parents } = manifest;
  for (let i = 0; i < codes.length; i++) {
    const p = parents[i];
    if (p >= 0) {
      if (!cutouts.has(codes[p])) cutouts.set(codes[p], []);
      cutouts.get(codes[p]).push(codes[i]);
    }
  }
  const regions = [];
  for (const code of codes) {
    const holes = cutouts.get(code) ?? [];
    if (holes.reduce((n, c) => n + 4 ** (code.length - c.length), 0) === 1)
      continue;
    regions.push({ code, holes, key: holes.join(",") });
  }
  regions.sort((a, b) => b.code.length - a.code.length);
  layouts.set(manifest, regions);
  return regions;
}

export function assemble_layout(manifest, cache, budget, routePending = false) {
  const policy = manifest.budgets[budget] ?? manifest.budgets[2000000];
  const tiles = [];
  for (const { code, holes, key } of fixed_regions(manifest)) {
    if (routePending && code.length < manifest.level) break;
    const tile = cache.get(code);
    if (!tile) continue;
    tile.set_stride(policy.strides[code.length]);
    if (tile.fixedHoles !== key) {
      for (const mirror of [false, true]) tile.set_cutouts(mirror, holes);
      tile.fixedHoles = key;
    }
    tiles.push({ code, tile });
  }
  return tiles;
}

export function cull_layout(tiles, state, view, vertical) {
  const { planes } = flight_view(state, view.width, view.height);
  const visible = [],
    levels = new Set();
  for (const { code, tile } of tiles) {
    let shown = false;
    for (const patch of tile.patches) {
      patch.object.visible = Number.isFinite(
        distance(
          code,
          patch.topology.mirror_y,
          state,
          planes,
          view.haze ?? 0,
          vertical,
        ),
      );
      shown ||= patch.object.visible;
    }
    tile.group.visible = shown;
    if (shown) {
      visible.push(tile);
      levels.add(code.length);
    }
  }
  return { visible, levels: [...levels].sort((a, b) => a - b).join("/") };
}
