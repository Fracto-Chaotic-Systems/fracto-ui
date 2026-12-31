// contributors: OpenAI Codex (GPT-6), destination detail requested by Mike Hall.
import { bounds_from_short_code } from "@fracto/sdk/utils/TileBounds.js";
import { same_inventory_revision } from "@fracto/sdk/terrain/Revision.js";
import { compact_profile } from "../../assets/WindowMeshReader.js";

import { DEFAULT_FLIGHT_PLAN, destination_plan } from "../flight/FlightPlan.js";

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
export async function request_focus_plan(api, destination, signal) {
  const { core, octave, magnitude } = destination;
  const level = Math.min(10, Math.ceil(Math.log2(8 / magnitude)));
  if (level <= 5) return null;
  const edge = 2 ** (2 - level);
  const radius = Math.hypot(octave.x - core.x, octave.y - core.y);
  const span = Math.max(
    4,
    Math.ceil((2 * (radius + corridor(magnitude, edge))) / edge),
  );
  return api.mesh_terrain(
    {
      focal_point_x: (core.x + octave.x) / 2,
      focal_point_y: Math.abs((core.y + octave.y) / 2),
      scope: span * edge,
      aspect_ratio: 1,
      minimum_resolution: span * 256,
    },
    { signal, cache: "no-store" },
  );
}

export async function flight_focus(api, catalog, destination, signal, early) {
  const level = Math.min(10, Math.ceil(Math.log2(8 / destination.magnitude)));
  const records = new Map();
  const { namespace, profile, inventory_epoch, inventory_revision } =
    catalog.plan;
  if (level <= 5 || profile.version !== 3) {
    const fine = new Map(
      [...catalog.records].filter(([code]) => code.length === 5),
    );
    for (const code of route_meshes(destination, fine))
      records.set(code, centered(fine.get(code)));
    return records;
  }
  // A speculative plan may predate a publication in the world catalog.
  const plan = early && early.inventory_revision >= inventory_revision
    ? early
    : await request_focus_plan(api, destination, signal);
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
