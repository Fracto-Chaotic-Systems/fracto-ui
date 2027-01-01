// contributors: OpenAI Codex (GPT-6), destination detail requested by Mike Hall.
import { bounds_from_short_code } from "@fracto/sdk/utils/TileBounds.js";
import { same_inventory_revision } from "@fracto/sdk/terrain/Revision.js";
import { compact_profile } from "../../assets/WindowMeshReader.js";

import { DEFAULT_FLIGHT_PLAN, destination_plan } from "../flight/FlightPlan.js";
import manifests from "./FlightManifests.json" with { type: "json" };

export function flight_geometry({ core, octave, magnitude }) {
  return [core.x, core.y, octave.x, octave.y, magnitude];
}

export function flight_manifest(destination) {
  const manifest = manifests[destination.code];
  const geometry = flight_geometry(destination);
  if (manifest?.geometry?.every((v, i) => v === geometry[i])) return manifest;
}

export function ordered_route(destination, records) {
  const manifest = flight_manifest(destination);
  return manifest
    ? manifest.layers
        .at(-1)
        .map(([code]) => code)
        .filter((code) => records.has(code))
    : route_meshes(destination, records);
}

// Sample a full lap in travel order. Each point looks ahead to the next
// patch of terrain, including the reflected placement of the same file.
const SAMPLES = 96;
function corridor(magnitude, edge) {
  // At most sqrt(2) radii per radian. Half a sample interval covers
  // the arc between neighboring poses even at the fastest crossing.
  return (
    Math.min(1.5 * edge, 1.5 * magnitude) +
    (Math.SQRT2 * Math.PI * magnitude) / SAMPLES
  );
}

export function route_meshes(destination, records) {
  const { sample } = destination_plan(destination);
  const remaining = [...records.keys()].map((code) => {
    const { left, right, top, bottom } = bounds_from_short_code(code);
    const pad = corridor(destination.magnitude, right - left);
    return {
      code,
      left: left - pad,
      right: right + pad,
      top: top + pad,
      bottom: bottom - pad,
    };
  });
  const order = new Set();
  for (let i = 0; i < SAMPLES; i++) {
    const pose = sample({
      elapsed_seconds: (i * DEFAULT_FLIGHT_PLAN.period_seconds) / SAMPLES,
    });
    const x = pose.position_re;
    const y = Math.abs(pose.position_im);
    for (const tile of remaining) {
      if (
        x >= tile.left &&
        x <= tile.right &&
        y >= tile.bottom &&
        y <= tile.top
      )
        order.add(tile.code);
    }
  }
  return [...order];
}

function centered(record) {
  const { left, right, top, bottom } = bounds_from_short_code(
    record.short_code,
  );
  return { ...record, x: (left + right) / 2, y: (top + bottom) / 2 };
}

// Size a single native manifest for both lobes and their surroundings.
// Changing the requested pixel count with the scope preserves tile depth.
export function flight_window(destination) {
  const { core, octave, magnitude } = destination;
  const level = Math.min(10, Math.ceil(Math.log2(8 / magnitude)));
  const edge = 2 ** (2 - level);
  const radius = Math.hypot(octave.x - core.x, octave.y - core.y);
  const span = Math.max(
    4,
    Math.ceil((2 * (radius + corridor(magnitude, edge))) / edge),
  );
  return {
    level,
    query: {
      focal_point_x: (core.x + octave.x) / 2,
      focal_point_y: Math.abs((core.y + octave.y) / 2),
      scope: span * edge,
      aspect_ratio: 1,
      minimum_resolution: span * 256,
    },
  };
}

export async function request_focus_plan(api, destination, signal) {
  const { level, query } =
    flight_manifest(destination) ?? flight_window(destination);
  if (level <= 5) return null;
  return api.mesh_terrain(query, { signal, cache: "no-store" });
}

export async function flight_focus(api, catalog, destination, signal, early) {
  const level = Math.min(10, Math.ceil(Math.log2(8 / destination.magnitude)));
  const records = new Map();
  const { profile, inventory_revision } = catalog.plan;
  if (level <= 5 || profile.version !== 3) {
    const fine = new Map(
      [...catalog.records].filter(([code]) => code.length === 5),
    );
    for (const code of ordered_route(destination, fine))
      records.set(code, centered(fine.get(code)));
    return records;
  }
  // A speculative plan may predate a publication in the world catalog.
  const plan =
    early && early.inventory_revision >= inventory_revision
      ? early
      : await request_focus_plan(api, destination, signal);
  return focus_records(catalog, plan, level);
}

// Optional parent layers are independent of the fine request. A server with
// only a sparse local sample can still supply the original destination.
export async function flight_layer(api, catalog, manifest, layer, signal) {
  const level = layer[0][0].length;
  let source = catalog.records;
  if (level > 5) {
    if (catalog.levels && !catalog.levels.includes(level)) return new Map();
    const query = {
      ...manifest.query,
      minimum_resolution:
        manifest.query.minimum_resolution / 2 ** (manifest.level - level),
    };
    const plan = await api.mesh_terrain(query, { signal, cache: "no-store" });
    source = focus_records(catalog, plan, level);
  }
  const records = new Map();
  for (const [code] of layer)
    if (source.has(code)) records.set(code, centered(source.get(code)));
  return records;
}

function focus_records(catalog, plan, level) {
  const { namespace, profile, inventory_epoch, inventory_revision } =
    catalog.plan;
  const records = new Map();
  if (
    plan.boundary_policy !== "neighbor-halo-v1" ||
    !Number.isSafeInteger(plan.inventory_revision) ||
    plan.inventory_revision < inventory_revision ||
    !same_inventory_revision(plan, {
      namespace,
      profile,
      inventory_epoch,
      revision: plan.inventory_revision,
    })
  )
    throw Error("Destination inventory changed");
  if (plan.level !== level) return records;
  for (const { short_code, sha256 } of plan.tiles) {
    if (
      !/^[01][0-3]{5,9}$/.test(short_code) ||
      short_code.length !== level ||
      !/^[a-f0-9]{64}$/.test(sha256)
    )
      throw Error("Invalid destination mesh");
    records.set(
      short_code,
      centered({
        short_code,
        sha256,
        namespace,
        profile: compact_profile(profile),
      }),
    );
  }
  return records;
}
