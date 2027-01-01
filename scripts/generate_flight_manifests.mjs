// OpenAI Codex (GPT-6). Geometry only. File identities always come from the server.
import { WORLD_LAYOUTS } from "@fracto/sdk/game/WorldLayouts.js";
import { tile_code_for_point } from "@fracto/sdk/FractoTileGeometry.js";
import { bounds_from_short_code } from "@fracto/sdk/utils/TileBounds.js";
import { create_auto_pilot } from "../src/pages/games/flight/AutoPilot.js";
import { DEFAULT_FLIGHT_PLAN } from "../src/pages/games/flight/FlightPlan.js";
import {
  create_flight_state,
  INITIAL_FLIGHT_STATE,
} from "../src/pages/games/flight/FlightState.js";
import { flight_haze_density } from "../src/pages/games/flight/FlightAtmosphere.js";
import {
  flight_view,
  distance,
  FLIGHT_BUDGETS,
  visible_in_flight,
} from "../src/pages/games/meshflight/MeshFlightSelection.js";
import {
  flight_window,
  route_meshes,
  flight_geometry,
} from "../src/pages/games/meshflight/MeshFlightFocus.js";
import { writeFile, readFile } from "node:fs/promises";
import process from "node:process";

function build(destination) {
  const { level, query } = flight_window(destination);
  const edge = 4 / 2 ** level;
  const candidates = new Map();
  const span = query.minimum_resolution / 256;
  for (let i = -span / 2; i <= span / 2; i++)
    for (let j = -span / 2; j <= span / 2; j++) {
      const code = tile_code_for_point(
        query.focal_point_x + i * edge,
        query.focal_point_y + j * edge,
        level,
      );
      if (code) candidates.set(code, true);
    }
  const fine = route_meshes(destination, candidates);
  const flight = create_flight_state(INITIAL_FLIGHT_STATE);
  const pilot = create_auto_pilot();
  pilot.fly_to(destination, flight);
  const frames = [];
  for (let i = 0; i < 96; i++) {
    const pose = flight.get_snapshot();
    frames.push({ pose, ...flight_view(pose, 960, 540) });
    for (let j = 0; j < 20; j++)
      flight.update(
        pilot.step(
          flight.get_snapshot(),
          null,
          DEFAULT_FLIGHT_PLAN.period_seconds / 1920,
        ),
      );
  }
  const layers = [];
  for (let depth = Math.max(5, level - 2); depth <= level; depth++) {
    const tiles = [...new Set(fine.map((c) => c.slice(0, depth)))].map(
      (code) => {
        const first = frames.findIndex(({ pose, planes }) =>
          visible_in_flight(code, pose, planes, flight_haze_density(25), 1.25),
        );
        const b = bounds_from_short_code(code);
        const proximity = Math.hypot(
          (b.left + b.right) / 2 - query.focal_point_x,
          (b.top + b.bottom) / 2 - query.focal_point_y,
        );
        return { code, first, proximity };
      },
    );
    tiles.sort(
      (a, b) =>
        (a.first < 0 ? 96 : a.first) - (b.first < 0 ? 96 : b.first) ||
        a.proximity - b.proximity,
    );
    layers.push(tiles.map(({ code, first }) => [code, first]));
  }
  const background = new Set();
  for (const depth of [5, 4]) {
    const size = 4 / 2 ** depth;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const code = tile_code_for_point(
          query.focal_point_x + i * size,
          query.focal_point_y + j * size,
          depth,
        );
        if (code) background.add(code);
      }
  }
  const roots = Array.from({ length: 32 }, (_, i) =>
    i.toString(4).padStart(3, "0"),
  );
  const target = layers.at(-1).map(([code]) => code);
  const codes = [
    ...new Set([
      ...target.slice(0, 3),
      ...layers
        .slice(0, -1)
        .flat()
        .map(([code]) => code),
      ...target,
      ...background,
      ...roots,
    ]),
  ];
  const layout = fixed_layout(codes, frames);
  return {
    geometry: flight_geometry(destination),
    level,
    query,
    layers,
    ...layout,
  };
}

// Count both hemispheres and assume even completely covered parents draw.
// A single stride per level avoids changing shared edge samples mid-flight.
function fixed_layout(codes, frames) {
  const counts = frames.map(({ pose, planes }) => {
    const count = Array(11).fill(0);
    for (const code of codes)
      for (const mirror of [false, true]) {
        if (
          Number.isFinite(
            distance(code, mirror, pose, planes, flight_haze_density(25), 1.25),
          )
        )
          count[code.length]++;
      }
    return count;
  });
  const levels = [...new Set(codes.map((code) => code.length))].sort(
    (a, b) => b - a,
  );
  const budgets = {};
  for (const budget of FLIGHT_BUDGETS) {
    const strides = Object.fromEntries(levels.map((l) => [l, 8]));
    const triangles = (l) => 2 * (256 / strides[l]) ** 2;
    const peak = () =>
      Math.max(
        ...counts.map((c) =>
          levels.reduce((sum, l) => sum + c[l] * triangles(l), 2),
        ),
      );
    for (const l of levels) {
      const minimum = l === 10 ? 1 : l >= 5 ? 2 : 4;
      while (strides[l] > minimum) {
        strides[l] /= 2;
        if (peak() > budget) {
          strides[l] *= 2;
          break;
        }
      }
    }
    if (peak() > budget) throw Error("Flight layout exceeds budget");
    // RGBA texture with mipmaps, elevation buffer and two index buffers.
    const gpuBytes = codes.reduce(
      (n, code) =>
        n +
        Math.ceil((256 ** 2 * 4 * 4) / 3) +
        257 ** 2 * 4 +
        2 * triangles(code.length) * 12,
      0,
    );
    budgets[budget] = { strides, peak: peak(), gpuBytes };
  }
  // A prefix is the exact UV rectangle to subtract from its nearest
  // resident ancestor, including when intermediate files are unavailable.
  const set = new Set(codes);
  const parents = codes.map((code) => {
    let parent = code.slice(0, -1);
    while (parent && !set.has(parent)) parent = parent.slice(0, -1);
    return parent ? codes.indexOf(parent) : -1;
  });
  return { codes, parents, budgets };
}

const destinations = WORLD_LAYOUTS.flatMap((l) =>
  l.rings.flatMap((r) => r.emblems),
);
const lines = destinations.map(
  (d) => JSON.stringify(d.code) + ":" + JSON.stringify(build(d)),
);
const output = "{\n" + lines.join(",\n") + "\n}\n";
const file = new URL(
  "../src/pages/games/meshflight/FlightManifests.json",
  import.meta.url,
);
if (process.argv.includes("--check")) {
  if ((await readFile(file, "utf8")) !== output)
    throw Error("Run npm run generate:flight-manifests");
} else await writeFile(file, output);
console.log(destinations.length, "flight manifests");
