import { compact_profile } from "../../assets/WindowMeshReader.js";
import { bounds_from_short_code } from "@fracto/sdk/utils/TileBounds.js";
import { same_inventory_revision } from "@fracto/sdk/terrain/Revision.js";
import { mesh_flight_camera } from "./MeshFlightCamera.js";

export function horizon_peak(degrees) {
  return (
    1 + 2 * Math.tan((Math.max(-25, Math.min(30, degrees)) * Math.PI) / 180)
  );
}

// Two small whole-world plans cover the seed and both refinement rings.
// Ignore deeper refinements even if the service later has them.
export async function flight_catalog(api, signal) {
  const options = { signal, cache: "no-store" };
  const plans = await Promise.all(
    [2048, 4096].map((minimum_resolution) =>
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
  );
  const summary = await api.mesh_inventory(options);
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
      inventory_epoch: summary.inventory_epoch,
      inventory_revision: summary.revision,
      sha256,
    });
  }
  for (const plan of plans) {
    if (
      plan.boundary_policy !== "neighbor-halo-v1" ||
      !same_inventory_revision(plan, summary)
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
  return { records, roots, plan: plans[0] };
}

const bounds = new Map();
function distance(code, mirror, state, planes, haze, vertical) {
  if (!bounds.has(code)) bounds.set(code, bounds_from_short_code(code));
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

export function select_flight(
  { records, roots },
  resident,
  state,
  { width, height, haze = 0, mode = "auto", vertical = 1.25, refinement = 1 },
  previous = new Set(),
) {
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
    if (
      level >= 5 ||
      mode !== "auto" ||
      pixels < refinement * (previous.has(key) ? 0.85 : 1.05)
    )
      return;
    const children = [0, 1, 2, 3].map((i) => code + i);
    if (!children.every((c) => records.has(c))) return;
    candidates.push({ key, children, d, patch });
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
      request(code, Number.isFinite(near) ? near : 1e9);
    if (resident.has(code)) for (const m of [false, true]) visit(code, m);
  }
  // Cap the fine ring independently of DPR. Always request an entire quartet.
  for (const level of [3, 4]) {
    const ring = candidates
      .filter((c) => c.patch.code.length === level)
      .sort((a, b) => a.d - b.d);
    for (const { key, children, d, patch } of ring.slice(
      0,
      level === 4 ? 12 : ring.length,
    )) {
      split.add(key);
      for (const code of children) request(code, d);
      if (!children.every((c) => resident.has(c))) continue;
      placements.splice(placements.indexOf(patch), 1);
      for (const child of children) visit(child, patch.mirror_y);
    }
  }
  const queue = [...wanted.keys()]
    .filter((c) => !resident.has(c))
    .sort((a, b) => a.length - b.length || wanted.get(a) - wanted.get(b));
  return { placements, split, wanted, queue };
}
