// OpenAI Codex (GPT-6). Measure the production flight stream on an isolated origin.
import { WORLD_LAYOUTS } from "@fracto/sdk/game/WorldLayouts.js";
import { mesh_query } from "@fracto/sdk/terrain/Profile.js";
import { start_mesh_flight_scene } from "../src/pages/games/meshflight/MeshFlightRuntime.js";
import {
  create_flight_state,
  INITIAL_FLIGHT_STATE,
} from "../src/pages/games/flight/FlightState.js";
import { DEFAULT_FLIGHT_PLAN } from "../src/pages/games/flight/FlightPlan.js";
import { create_auto_pilot } from "../src/pages/games/flight/AutoPilot.js";
import { mesh_storage } from "../src/pages/games/meshflight/MeshFlightCache.js";
import {
  FLIGHT_BUDGETS,
  flight_record,
} from "../src/pages/games/meshflight/MeshFlightSelection.js";

import { flight_manifest } from "../src/pages/games/meshflight/MeshFlightFocus.js";
const destinations = WORLD_LAYOUTS.flatMap((l) => l.rings).flatMap(
  (r) => r.emblems,
);
const nextFrame = () =>
  new Promise((resolve) => requestAnimationFrame(resolve));
const round = (n) => Math.round(n * 10) / 10;
const totalBytes = 8314682;
// SHA-256 of JSON-encoded, sorted [short code, compressed SHA-256] pairs
// from the original tiles service flight-sample-v3 manifest.
const fingerprint =
  "1816821ad89d07cf8e35ddd24af66e56dc2ebbdf07f878bb3ef2f699e79132b7";

async function verifySample(catalog, decoded) {
  const codes = [...catalog.roots, ...catalog.route];
  if (
    catalog.roots.length !== 20 ||
    catalog.route.length !== 55 ||
    codes.some((code) => !decoded.has(code)) ||
    decoded.size !== 75
  )
    throw Error("Expected all 20 roots and 55 destination meshes");
  const pairs = codes
    .map((code) => [code, flight_record(catalog, code).sha256])
    .sort();
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(pairs)),
  );
  if (
    Array.from(new Uint8Array(digest), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("") !== fingerprint
  )
    throw Error("Local meshes differ from the original W4-F1b sample");
}

export async function measure(canvas, mode, source = "local") {
  const lab = source !== "local";
  const destination = destinations.find(
    (d) => d.code === (lab ? "W7-N1a" : "W4-F1b"),
  );
  const manifest = flight_manifest(destination);
  const layerCodes = manifest.layers.map((layer) =>
    layer.map(([code]) => code),
  );
  const planned = new Set(layerCodes.flat());
  const base = lab
    ? "http://10.0.0." + source + ":3000/api/tiles/"
    : "http://127.0.0.1:3104/";
  const pilot = create_auto_pilot();
  const flight = create_flight_state(INITIAL_FLIGHT_STATE);
  const decoded = new Map();
  const times = {};
  const downloads = [];
  const failedTransfers = [];
  let stream, error, start;
  const elapsed = () => performance.now() - start;
  async function get(path, { signal }) {
    const response = await fetch(base + path, {
      signal,
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
    });
    if (!response.ok) throw Error(path + " HTTP " + response.status);
    return response;
  }
  const api = {
    flightSource: base,
    mesh_inventory: async (options) =>
      (await get("mesh_inventory", options)).json(),
    mesh_terrain: async (params, options) =>
      (
        await get("mesh_terrain?" + new URLSearchParams(params), options)
      ).json(),
    async mesh_file(code, options) {
      const sent = elapsed();
      const response = await get(
        "meshes/" + code + mesh_query(options.identity),
        options,
      ).catch((error) => {
        failedTransfers.push({ code, reason: error.message });
        throw error;
      });
      const headers = elapsed();
      const bytes = await response.arrayBuffer();
      downloads.push({
        code,
        sent,
        headers,
        end: elapsed(),
        bytes: bytes.byteLength,
      });
      return bytes;
    },
  };
  const scene = start_mesh_flight_scene(canvas, flight, {
    on_error: (e) => {
      error = e;
    },
    on_frame: (triangles, levels) => {
      if (!stream?.visible.length) return;
      peakTriangles = Math.max(peakTriangles, triangles);
      times.firstTerrain ??= elapsed();
      for (const level of levels.split("/"))
        if (Number(level) >= (lab ? 7 : 10) && Number(level) <= manifest.level)
          times["firstLevel" + level] ??= elapsed();
    },
  });
  let peakTriangles = 0;
  if (error) throw error;
  const gl = canvas.getContext("webgl2");
  const debug = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = debug
    ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
    : gl.getParameter(gl.RENDERER);
  const fail = () => {
    error = Error("Inventory changed during test");
  };
  function check() {
    if (error) throw error;
    if (
      stream.failures.size ||
      stream.focusFailed ||
      stream.failedBlocks.size ||
      stream.layerFailed ||
      stream.validationFailed ||
      elapsed() > (lab ? 600000 : 60000)
    )
      throw Error(
        JSON.stringify({
          mode,
          times,
          decoded: decoded.size,
          failedCodes: [...stream.failures],
          failedTransfers,
          stats: stream.stats(flight.get_snapshot()),
        }),
      );
  }
  try {
    scene.resize(960, 540, 1);
    scene.set_haze(25);
    start = performance.now();
    pilot.fly_to(destination, flight);
    stream = scene.connect(api, fail);
    scene.configure({
      mode: "auto",
      angle: -12,
      destination,
      budget: FLIGHT_BUDGETS.at(-1),
    });
    for (const worker of stream.workers)
      worker.addEventListener("message", ({ data }) => {
        if (!data.mesh || decoded.has(data.code)) return;
        decoded.set(data.code, {
          prepared: data.preparedHit,
          decode: data.decodeMs,
          relief: data.reliefMs,
          lookup: data.lookupMs,
        });
        if (
          !times.routeReady &&
          layerCodes.at(-1).every((code) => decoded.has(code))
        )
          times.routeReady = elapsed();
        if (lab) {
          if (
            !times.coarseReady &&
            layerCodes[0].every((code) => decoded.has(code))
          )
            times.coarseReady = elapsed();
          if (
            !times.middleReady &&
            layerCodes[1].every((code) => decoded.has(code))
          )
            times.middleReady = elapsed();
          if (
            !times.corridorReady &&
            layerCodes.every((layer) =>
              layer.every((code) => decoded.has(code)),
            )
          )
            times.corridorReady = elapsed();
        } else if (decoded.size === 75) times.allDecoded = elapsed();
      });
    let last = start;
    while (true) {
      await nextFrame();
      check();
      const now = performance.now();
      flight.update(
        pilot.step(flight.get_snapshot(), null, (now - last) / 1000),
      );
      last = now;
      if (stream.catalog?.route?.length) times.planReady ??= elapsed();
      if (
        (lab
          ? times.corridorReady && times.firstLevel9
          : times.allDecoded && times.firstLevel10) &&
        stream.wanted.size === stream.cache.size &&
        !stream.active.size &&
        !stream.staging.length
      )
        break;
    }
    times.layoutReady = elapsed();
    await stream.validation;
    check();
    const stable = new Map(
      [...stream.cache].map(([code, tile]) => [
        code,
        {
          tile,
          holes: tile.fixedHoles,
          geometries: tile.patches.map((p) => p.object.geometry),
        },
      ]),
    );
    if (!lab) {
      times.queueDrained = elapsed();
      await verifySample(stream.catalog, decoded);
    }
    const stats = stream.stats(flight.get_snapshot());
    if (stats.routeReady !== (lab ? 83 : 55) || stats.profileVersion !== 3)
      throw Error("Incomplete Mesh v3 route");
    // Exercise all 96 positions after loading. This is an accelerated coverage
    // check, not a frame rate measurement or part of the loading interval.
    const lapLevels = {};
    for (let i = 1; i <= 96; i++) {
      const previous = stream.last;
      for (let j = 0; j < 20; j++)
        flight.update(
          pilot.step(
            flight.get_snapshot(),
            null,
            DEFAULT_FLIGHT_PLAN.period_seconds / (96 * 20),
          ),
        );
      // Allow the renderer to update the camera and cull the fixed placements.
      do {
        await nextFrame();
        check();
      } while (stream.last === previous);
      if (
        stream.cache.size !== stable.size ||
        [...stable].some(
          ([code, s]) =>
            stream.cache.get(code) !== s.tile ||
            s.tile.fixedHoles !== s.holes ||
            s.tile.patches.some(
              (p, j) => p.object.geometry !== s.geometries[j],
            ),
        )
      )
        throw Error("Fixed terrain changed during the lap");
      for (const level of stream.levels.split("/"))
        lapLevels[level] = (lapLevels[level] ?? 0) + 1;
    }
    // Lab scenery follows the live camera beyond the fixed corridor. Do not
    // wait on unrelated requests once the route and lap have been measured.
    while (!lab && (stream.active.size || stream.pendingBlocks.size)) {
      await nextFrame();
      check();
    }
    const additionalReads = stream.networkReads - stats.networkReads;
    if (additionalReads || (mode === "warm" && stream.networkReads))
      throw Error("Unexpected fixed layout network read");
    const corridorReads = downloads.filter((d) => planned.has(d.code));
    if (
      lab &&
      (corridorReads.length !== (mode === "cold" ? 114 : 0) ||
        [...planned].some((code) => !decoded.has(code)))
    )
      throw Error("Unexpected W7-N1a corridor reads " + corridorReads.length);
    const bytes = downloads.reduce((n, d) => n + d.bytes, 0);
    if (
      !lab &&
      (additionalReads ||
        stats.networkReads !== downloads.length ||
        (mode === "cold"
          ? stats.cacheHits !== 0 ||
            downloads.length !== 75 ||
            bytes !== totalBytes
          : stats.cacheHits !== 75 || downloads.length !== 0))
    )
      throw Error(
        JSON.stringify({
          mode,
          bytes,
          additionalReads,
          downloads: downloads.length,
          stats,
        }),
      );
    if (!lab && (await mesh_storage.size()) !== totalBytes)
      throw Error("Incomplete persistent mesh cache");
    const mean = (key) =>
      round(
        [...decoded.values()].reduce((n, d) => n + d[key], 0) / decoded.size,
      );
    return {
      mode,
      renderer,
      cachedStart: stream.cachedStart,
      validationMs: round(stream.validatedAt - start),
      residentFiles: stable.size,
      failedTransfers,
      peakTriangles,
      stableSamples: 96,
      workers: stream.workers.length,
      cacheHits: stream.cacheHits,
      corridorReads: corridorReads.length,
      corridorBytes: corridorReads.reduce((sum, d) => sum + d.bytes, 0),
      levelsAtReadiness: stats.levels,
      lapLevels,
      backgroundPending: stream.active.size,
      preparedCorridorHits: [...planned].filter(
        (code) => decoded.get(code)?.prepared,
      ).length,
      preparedHits: [...decoded.values()].filter((d) => d.prepared).length,
      networkReads: stream.networkReads,
      bytes,
      additionalReads,
      manifestMs: round(stream.routeStart - start),
      emptyCacheConfirmed: !!stream.coldQueue,
      firstRequestMs: downloads.length
        ? round(Math.min(...downloads.map((d) => d.sent)))
        : null,
      firstBodyMs: downloads.length
        ? round(Math.min(...downloads.map((d) => d.end)))
        : null,
      timesMs: Object.fromEntries(
        Object.entries(times).map(([k, v]) => [k, round(v)]),
      ),
      downloadSpanMs: downloads.length
        ? round(
            Math.max(...downloads.map((d) => d.end)) -
              Math.min(...downloads.map((d) => d.sent)),
          )
        : 0,
      meanHeadersMs: downloads.length
        ? round(
            downloads.reduce((n, d) => n + d.headers - d.sent, 0) /
              downloads.length,
          )
        : null,
      meanLookupMs: mode === "warm" ? mean("lookup") : null,
      meanDecodeMs: mean("decode"),
      meanReliefMs: mean("relief"),
      recentGeometryMs: stats.costs[2],
      recentTextureMs: stats.costs[3],
    };
  } finally {
    scene.destroy();
  }
}
