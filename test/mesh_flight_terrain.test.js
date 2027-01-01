import {
  flight_relief,
  relief_preferences,
} from "../src/pages/games/meshflight/MeshFlightRelief.js";
import { cached_mesh, mesh_cache_key, mesh_storage } from "../src/pages/games/meshflight/MeshFlightCache.js";
import { decode_flight_mesh } from "../src/pages/games/meshflight/MeshFlightDecode.js";
import { read_prepared, save_prepared } from "../src/pages/games/meshflight/MeshFlightPrepared.js";
import { tile_code_for_point } from "@fracto/sdk/FractoTileGeometry.js";
import { WORLD_LAYOUTS } from "@fracto/sdk/game/WorldLayouts.js";
import { destination_plan, DEFAULT_FLIGHT_PLAN } from "../src/pages/games/flight/FlightPlan.js";
import { flight_focus, flight_layer, flight_manifest, flight_window, ordered_route, route_meshes } from "../src/pages/games/meshflight/MeshFlightFocus.js";
import MeshFlightTerrain from "../src/pages/games/meshflight/MeshFlightTerrain.js";
import { PerspectiveCamera, Vector3 } from "three";
import { apply_mesh_flight_camera } from "../src/pages/games/meshflight/MeshFlightCamera.js";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import assert from "node:assert/strict";
import {
  flight_catalog,
  flight_block,
  FLIGHT_BUDGETS,
  horizon_peak,
  select_flight,
} from "../src/pages/games/meshflight/MeshFlightSelection.js";
import { FlightStream, watch_flight } from "../src/pages/games/meshflight/MeshFlightStream.js";
import { save_layout, restore_layout, assemble_layout } from "../src/pages/games/meshflight/MeshFlightLayout.js";
import { INITIAL_FLIGHT_STATE } from "../src/pages/games/flight/FlightState.js";
import { window_layout } from "@fracto/sdk/terrain/Window.js";
import { TERRAIN_MESH_PROFILE_V3 } from "@fracto/sdk/terrain/Profile.js";

test("the manually controlled camera actually moves the eye and updates the view matrix", () => {
  const camera = new PerspectiveCamera(60, 1, 0.05, 8000);
  camera.matrixAutoUpdate = false;
  for (const pitch of [-90, 0, -35]) {
    apply_mesh_flight_camera(camera, {
      ...INITIAL_FLIGHT_STATE,
      camera_pitch_deg: pitch,
    });
    camera.updateMatrixWorld();
    const eye = new Vector3(0, 1, 0).applyMatrix4(camera.matrixWorldInverse);
    assert(eye.length() < 1e-8);
    const angle = (pitch * Math.PI) / 180;
    const point = new Vector3(0, 1 + Math.sin(angle), -Math.cos(angle)).project(
      camera,
    );
    assert(Math.abs(point.x) + Math.abs(point.y) < 1e-8);
    assert(point.z > -1 && point.z < 1);
  }
});

import {
  development_flight_source,
  saved_flight_source,
  lab_flight_reader,
} from "../src/pages/games/meshflight/MeshFlightSource.js";
test("flight plans restore only supported development mesh servers", () => {
  for (const host of ["local", "98", "182"]) {
    assert.equal(saved_flight_source(host, true), host);
    assert.equal(saved_flight_source(host, false), "local");
  }
  for (const value of [undefined, "", "99", 98, "http://example.com"])
    assert.equal(saved_flight_source(value, true), "local");
});
test("only the loopback development UI selects a read-only lab mesh source", async () => {
  assert(development_flight_source(new URL("http://localhost:3106/games")));
  for (const url of [
    "http://localhost:3006",
    "http://10.0.0.98:3106",
    "http://localhost:3000",
  ])
    assert(!development_flight_source(new URL(url)));
  assert.throws(() => lab_flight_reader("99"));
  const calls = [];
  const api = lab_flight_reader("182", async (url, options) => {
    calls.push({ url, options });
    return Response.json({});
  });
  await api.mesh_inventory({ method: "POST", credentials: "include" });
  await api.mesh_terrain({ scope: 4 });
  await api.mesh_file("03300");
  await api.mesh_file("0330000000");
  await assert.rejects(api.mesh_file("03300000000"));
  await assert.rejects(api.mesh_file("../mesh-work"));
  assert.equal(calls.length, 4);
  for (const { url, options } of calls) {
    assert(url.startsWith("http://10.0.0.182:3000/api/tiles/"));
    assert.equal(options.method, "GET");
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
  }
});

const namespace = "a".repeat(32);
const summary = {
  profile: TERRAIN_MESH_PROFILE_V3,
  namespace,
  inventory_epoch: "epoch",
  revision: 9,
};
const record = (short_code) => ({ short_code, sha256: "e".repeat(64) });
const children = (c) => [0, 1, 2, 3].map((i) => c + i);
const root = "033",
  quartet = children(root),
  fine = children("0330");
const catalog = {
  roots: [root],
  records: new Map([root, ...quartet, ...fine].map((c) => [c, record(c)])),
};
const state = {
  ...INITIAL_FLIGHT_STATE,
  position_re: -0.375,
  position_im: 0.375,
  altitude_world: 0.17,
  camera_pitch_deg: -90,
};
const view = { width: 960, height: 540 };
const codes = (s) => s.placements.map((p) => p.code);
function api() {
  return {
    mesh_inventory: async () => summary,
    mesh_terrain: async ({ minimum_resolution }) => {
      const level = minimum_resolution === 2048 ? 3 : 4;
      return {
        namespace,
        inventory_epoch: "epoch",
        inventory_revision: 9,
        profile: TERRAIN_MESH_PROFILE_V3,
        boundary_policy: "neighbor-halo-v1",
        level,
        tiles: (level === 3 ? [root] : quartet).map(record),
        refinements: [{ children: (level === 3 ? quartet : fine).map(record) }],
      };
    },
  };
}

test("parallel inventory reads recheck a newer world plan once", async () => {
  let reads = 0;
  const result = await flight_catalog({
    ...api(),
    mesh_inventory: async () => ({ ...summary, revision: 8 + reads++ }),
  });
  assert.equal(reads, 2);
  assert.equal(result.revision, 9);
});

test("two compatible read-only plans supply 3-5, rejecting revision drift and conflicting bytes", async () => {
  const a = api(),
    result = await flight_catalog(a);
  assert.deepEqual(result.roots, [root]);
  assert.equal(result.records.size, 9);
  await assert.rejects(
    flight_catalog({
      ...a,
      mesh_inventory: async () => ({ ...summary, revision: 8 }),
    }),
    /changed/,
  );
  await assert.rejects(
    flight_catalog({
      ...a,
      mesh_terrain: async (q) => {
        const p = await a.mesh_terrain(q);
        if (p.level === 4) p.tiles[0].sha256 = "f".repeat(64);
        return p;
      },
    }),
    /Invalid flight record/,
  );
});

test("whole child quartets swap atomically, with resident ancestors and grid for missing roots", () => {
  const resident = new Set([root, ...quartet.slice(0, 3)]);
  const select = () => select_flight(catalog, resident, state, view);
  assert.deepEqual(codes(select()), [root]);
  assert.deepEqual(select().queue, [quartet[3]]);
  resident.add(quartet[3]);
  assert.ok(codes(select()).includes("0330"));
  fine.forEach((c) => resident.add(c));
  const near = codes(select());
  assert(!near.includes("0330") && near.some((c) => c.length === 5));
  assert.deepEqual(
    codes(
      select_flight(catalog, resident, { ...state, altitude_world: 3 }, view),
    ),
    [root, root],
  );
  assert.deepEqual(
    codes(
      select_flight(
        catalog,
        resident,
        { ...state, position_re: 1.5 },
        { ...view, haze: 0.3 },
      ),
    ),
    [],
  );
  assert.deepEqual(
    codes(select_flight(catalog, resident, state, { ...view, mode: "3" })),
    [root],
  );
  assert.ok(
    codes(
      select_flight(catalog, resident, state, { ...view, mode: "4" }),
    ).every((c) => c.length === 4),
  );
  const south = select_flight(
    catalog,
    resident,
    { ...state, position_im: -0.375 },
    view,
  );
  assert.deepEqual(codes(south), near);
  assert(south.placements.every((p) => p.mirror_y));
});

test("hysteresis retains detail around one pixel per sample and releases it at distance", () => {
  const select = (h, previous) =>
    select_flight(
      catalog,
      catalog.records,
      { ...state, altitude_world: h },
      view,
      previous,
    );
  const entered = select(0.8);
  assert(entered.split.has("033N"));
  assert(
    !select_flight(
      catalog,
      catalog.records,
      { ...state, altitude_world: 0.8 },
      { ...view, refinement: 1.5 },
    ).split.has("033N"),
  );
  assert(!select(0.92).split.has("033N"));
  assert(select(0.92, entered.split).split.has("033N"));
  assert(!select(1.2, entered.split).split.has("033N"));
  assert.equal(horizon_peak(0), 1);
  assert(horizon_peak(-25) > 0 && horizon_peak(-25) < 0.1);
  assert(Math.abs(horizon_peak(30) - (1 + 2 / Math.sqrt(3))) < 1e-9);
});

test("worker stream bounds requests, retries failed files, rejects stale replies and releases the session", async (t) => {
  const requests = [],
    pending = [];
  let stopped = false;
  const worker = {
    postMessage: (m) => pending.push(m),
    terminate: () => {
      stopped = true;
    },
  };
  const stream = new FlightStream(
    {
      ...api(),
      mesh_file: async (code, { signal }) => {
        requests.push({ code, signal });
        return new ArrayBuffer(1);
      },
    },
    {
      create_worker: () => worker,
      on_error: assert.fail,
      refresh: assert.fail,
    },
  );
  t.after(() => stream.dispose());
  await stream.ready;
  const step = async (time) => {
    stream.update(state, view, time);
    await Promise.resolve();
  };
  await step(0);
  const reply = (m, extra) =>
    worker.onmessage({
      data: { id: m.id, code: m.record.short_code, ...extra },
    });
  reply(pending[0], { error: true });
  await step(120);
  assert.equal(requests.length, 1);
  stream.retry();
  await step(240);
  reply(pending[0], { error: true });
  assert.equal(stream.failures.size, 0);
  const validity = new Uint8Array(8257).fill(255);
  validity[8256] = 1;
  const mesh = {
    metadata: {
      profile: TERRAIN_MESH_PROFILE_V3,
      short_code: root,
      namespace,
      bounds: window_layout(root).bounds,
      minimum_height: 0.1,
      maximum_height: 0.9,
    },
    relief: flight_relief(
      {
        heights: new Float32Array(66049).fill(0.3),
        patterns: new Int32Array(65536).fill(1),
        validity,
      },
      4,
    ),
    validity,
    pixels: new Uint8Array(256 * 256 * 4),
  };
  mesh.fallback = flight_relief(
    {
      heights: new Float32Array(66049).fill(0.3),
      patterns: new Int32Array(65536).fill(1),
      validity,
    },
    8,
  );
  reply(pending[1], { mesh });
  // Simulate a completed future file that is outside the current view.
  stream.wanted.set(root, Infinity);
  await step(360);
  assert.equal(stream.cache.size, 0);
  assert.equal(stream.staging.length, 1);
  assert.equal(requests.length, 2);
  await step(460);
  assert.equal(stream.active.size, 4);
  assert(Math.abs(stream.height_at(-0.375, 0.375) - 0.745) < 1e-6);
  const reads = requests.length;
  stream.settings({
    mode: "auto",
    side: "beneath",
    angle: 0,
    grey: 200,
    pattern: 0,
  });
  assert.equal(stream.height_at(-0.375, 0.375), 0.5);
  await step(470);
  assert.equal(stream.height_at(-0.375, 0.375), 0.5);
  assert.equal(requests.length, reads);
  assert.equal(stream.vertical, 1.5);
  stream.settings({ mode: "3", side: "topside", angle: 0 });
  await step(580);
  assert(Math.abs(stream.height_at(-0.375, 0.375) - 0.255) < 1e-6);
  assert(requests.slice(2).every((r) => r.signal.aborted));
  assert.equal(stream.height_at(-0.375, -0.375), null);
  const stride = () => stream.visible[0].patches[0].topology.stride;
  const requestsBefore = requests.length;
  assert.equal(stride(), 4);
  let time = 480;
  stream.governor.resetTiming();
  await step(time);
  for (let i = 0; i < 80; i++) await step((time += 25));
  assert.equal(stream.stats(state).detail, "base");
  assert.equal(stride(), 8);
  for (let i = 0; i < 600; i++) await step((time += 10));
  assert.equal(stream.stats(state).detail, "full");
  assert.equal(stride(), 4);
  assert.equal(requests.length, requestsBefore);
  stream.dispose();
  assert(stopped);
  assert.equal(stream.group.children.length, 0);
});

function coastTile(code, pattern) {
  const validity = new Uint8Array(8257).fill(255);
  validity[8256] = 1;
  return {
    metadata: {
      short_code: code,
      namespace,
      bounds: window_layout(code).bounds,
      profile: TERRAIN_MESH_PROFILE_V3,
    },
    validity,
    heights: new Float32Array(66049).fill(0.25),
    patterns: new Int32Array(65536).fill(pattern),
    tones: new Uint8Array(65536),
  };
}

test("low iterations raise patterns and lower escapes, meeting at a common coast", () => {
  for (const stride of [1, 4, 8]) {
    const mesh = coastTile("010", 0);
    for (let y = 0; y < 256; y++)
      mesh.patterns.fill(-2, y * 256, y * 256 + 128);
    for (const x of [64, 192]) mesh.heights[x] = 0.85;
    mesh.heights[32] = mesh.heights[224] = 1;
    const { elevation: e } = flight_relief(mesh, stride);
    assert(e[16] < e[64] && e[64] < 0.5);
    assert(e[240] > e[192] && e[192] > 0.5);
    for (const x of [32, 128, 224]) assert.equal(e[x], 0.5);
    assert.equal(mesh.heights[16], 0.25);
    assert.equal(mesh.patterns[16], -2);
  }
});

test("a sub-stride island levels its triangle and invalid samples do not create coasts", () => {
  for (const stride of [4, 8]) {
    const mesh = coastTile("010", 0);
    mesh.patterns[257] = 7;
    const { elevation } = flight_relief(mesh, stride);
    for (const i of [0, stride, 257 * stride]) assert.equal(elevation[i], 0.5);
    assert(elevation[258 * stride] > 0.5);
    mesh.patterns[257] = -1;
    mesh.validity[258 >> 3] &= ~(1 << (258 % 8));
    assert(flight_relief(mesh, stride).elevation[0] > 0.5);
  }
});

test("streamed neighboring tiles share the coastline in either order, including mirrors and corners", () => {
  for (const reverse of [false, true]) {
    const edges = new Map();
    const tiles = [
      coastTile("010", 1),
      coastTile("011", 0),
      coastTile("012", 1),
      coastTile("013", 1),
    ];
    if (reverse) tiles.reverse();
    const surfaces = tiles.map(
      (mesh) =>
        new MeshFlightTerrain({
          edges,
          placements: [false, true].map((mirror_y) => ({
            mesh,
            mirror_y,
            stride: 8,
          })),
        }),
    );
    const { right, bottom, top } = window_layout("010").bounds;
    for (const surface of surfaces) {
      assert.equal(surface.height_at(right, bottom), 0.5);
      assert.equal(surface.height_at(right, -bottom), 0.5);
      const { mesh, object } = surface.patches[0];
      if (mesh.metadata.bounds.top === top) {
        assert.equal(surface.height_at(right, (top + bottom) / 2), 0.5);
        assert.equal(
          object.geometry.attributes.elevation.array[
            128 * 257 + (mesh.metadata.short_code === "010" ? 256 : 0)
          ],
          0.5,
        );
      }
    }
    surfaces.forEach((s) => s.dispose());
    assert.equal(edges.size, 0);
  }
});

test("banks taper smoothly on both sides without moving the far terrain", () => {
  const mesh = coastTile("010", 0);
  for (let y = 0; y < 256; y++) mesh.patterns.fill(3, y * 256, y * 256 + 128);
  const { elevation } = flight_relief(mesh, 4);
  const bank = (x) => Math.abs(elevation[128 * 257 + x] - 0.5);
  for (const direction of [-1, 1]) {
    const offsets = [0, 4, 8, 12, 16, 20].map((dx) =>
      bank((direction < 0 ? 124 : 128) + direction * dx),
    );
    assert.equal(offsets[0], 0);
    assert(
      offsets[1] > 0 &&
        offsets[1] < offsets[2] &&
        offsets[2] < offsets[3] &&
        offsets[3] < offsets[4],
    );
    assert.equal(offsets[4], offsets[5]);
  }
});

test("older relief settings preserve the view and invalid extents fall back independently", () => {
  assert.deepEqual(relief_preferences({ side: "topside", angle: 12 }), {
    side: "topside",
    angle: 12,
    grey: 100,
    pattern: 100,
  });
  assert.deepEqual(relief_preferences({ grey: 0, pattern: 201 }), {
    side: "beneath",
    angle: -12,
    grey: 0,
    pattern: 100,
  });
  assert.deepEqual(relief_preferences({ grey: "25", pattern: 200 }), {
    side: "beneath",
    angle: -12,
    grey: 100,
    pattern: 200,
  });
});

test("independent extents retain the coastline, mirrored heights and original GPU buffers", () => {
  const mesh = coastTile("010", 0);
  for (let y = 0; y < 256; y++) mesh.patterns.fill(2, y * 256, y * 256 + 128);
  const surface = new MeshFlightTerrain({
    placements: [false, true].map((mirror_y) => ({
      mesh,
      mirror_y,
      stride: 4,
    })),
  });
  const { left, right, top, bottom } = mesh.metadata.bounds;
  const { geometry, material } = surface.patches[0].object;
  const buffer = geometry.attributes.elevation;
  const version = buffer.version;
  const sample = (x, sign = 1) =>
    surface.height_at(left + (right - left) * x, (sign * (top + bottom)) / 2);
  for (const side of ["beneath", "topside"]) {
    const sign = side === "beneath" ? 1 : -1;
    for (const [grey, pattern] of [
      [100, 100],
      [0, 100],
      [200, 0],
      [25, 150],
      [0, 0],
    ]) {
      surface.set_relief(side, 1, grey, pattern);
      assert.equal(sample(0.5), 0.5);
      assert.equal(sample(0.25), 0.5 + (sign * 0.28125 * pattern) / 100);
      assert.equal(sample(0.75, -1), 0.5 - (sign * 0.28125 * grey) / 100);
      assert.equal(geometry.attributes.elevation, buffer);
      assert.equal(buffer.version, version);
      assert.equal(material.uniforms.relief.value, surface.relief);
    }
  }
  surface.dispose();
});

import {
  FlightGovernor,
  use_fine_grid,
} from "../src/pages/games/meshflight/MeshFlightGovernor.js";
import { flight_stride } from "../src/pages/games/meshflight/MeshFlightRelief.js";

test("governor ignores isolated stalls and pauses, sheds distant detail first and recovers gradually", () => {
  const g = new FlightGovernor();
  let time = 0;
  const frames = (n, dt) => {
    for (let i = 0; i < n; i++) g.frame((time += dt));
  };
  g.frame(time);
  frames(1, 510);
  frames(50, 10);
  assert.equal(g.tier, 2);
  frames(20, 25);
  frames(1, 2000);
  frames(20, 25);
  assert.equal(g.tier, 2);
  frames(20, 25);
  assert.equal(g.tier, 1);
  assert.deepEqual(
    [3, 4, 5].map((l) => use_fine_grid(l, g.tier)),
    [false, false, true],
  );
  frames(40, 25);
  assert.equal(g.tier, 0);
  frames(3 * 28, 18); // Three complete 504 ms windows in the dead band.
  assert.equal(g.tier, 0);
  frames(250, 10);
  assert.equal(g.tier, 0);
  frames(50, 10);
  assert.equal(g.tier, 1);
  frames(300, 10);
  assert.equal(g.tier, 2);
  assert.equal(g.changes, 4);
  frames(40, 25);
  assert.equal(g.tier, 1);
  frames(300, 10);
  assert.equal(g.tier, 1, "failed upgrade delays the next attempt");
  frames(300, 10);
  assert.equal(g.tier, 2);
});

function dualGrid(code, pattern) {
  const mesh = coastTile(code, pattern);
  const stride = flight_stride(code);
  mesh.heights[128 * 257 + stride] = 0.75;
  mesh.relief = flight_relief(mesh, stride);
  mesh.fallback = flight_relief(mesh, stride * 2);
  return mesh;
}

test("both grids switch geometry and contact together, retaining texture and mirrored elevation buffers", () => {
  for (const code of ["010", "0100", "01000", "010000001", "0100000000"]) {
    const mesh = dualGrid(code, 1),
      stride = flight_stride(code);
    assert.equal(256 / stride + 1, code.length === 10 ? 257 : code.length >= 5 ? 129 : 65);
    const { left, right, top, bottom } = mesh.metadata.bounds;
    const re = left + ((right - left) * stride) / 256,
      im = (top + bottom) / 2;
    const tile = new MeshFlightTerrain({
      placements: [false, true].map((mirror_y) => ({ mesh, mirror_y, stride })),
    });
    const [north, south] = tile.patches;
    const texture = north.object.material.uniforms.colors.value;
    const disposed = new Set();
    for (const patch of tile.patches)
      for (const grid of [patch.full, patch.fallback])
        grid.geometry.addEventListener("dispose", () => disposed.add(grid));
    for (const fine of [true, false, true, false]) {
      tile.set_detail(fine);
      const s = fine ? stride : stride * 2;
      assert.equal(north.topology.stride, s);
      assert.equal(north.object.geometry.index.count, 6 * (256 / s) ** 2);
      assert.equal(
        north.object.geometry.attributes.elevation,
        south.object.geometry.attributes.elevation,
      );
      assert.equal(south.object.material.uniforms.colors.value, texture);
      assert.equal(tile.height_at(re, im), fine ? 0.53125 : 0.78125);
      assert.equal(tile.height_at(re, -im), tile.height_at(re, im));
    }
    tile.dispose();
    assert.equal(disposed.size, 4);
  }
});

test("coastline stays shared between adjacent tiles on either grid without mixing their edge registrations", () => {
  const edges = new Map();
  const a = dualGrid("010", 1),
    b = dualGrid("011", 0);
  const tiles = [a, b].map(
    (mesh) =>
      new MeshFlightTerrain({ edges, placements: [{ mesh, stride: 4 }] }),
  );
  const { right, top, bottom } = a.metadata.bounds;
  for (const fine of [true, false, true]) {
    for (const tile of tiles) {
      tile.set_detail(fine);
      assert.equal(tile.height_at(right, (top + bottom) / 2), 0.5);
    }
  }
  tiles.forEach((t) => t.dispose());
  assert.equal(edges.size, 0);
});

import { TERRAIN_MESH_PROFILE_V3 as v3 } from "@fracto/sdk/terrain/Profile.js";
test("v3 rejects incomplete profiles, skips previews and discards late replies on invalidation", async () => {
  const service = {
    ...api(),
    mesh_inventory: async () => ({ ...summary, profile: v3 }),
    mesh_terrain: async (p) => ({
      ...(await api().mesh_terrain(p)),
      profile: v3,
    }),
    mesh_file: async () => new ArrayBuffer(1),
  };
  await assert.rejects(
    flight_catalog({
      ...service,
      mesh_inventory: async () => ({ ...summary, profile: undefined }),
    }),
  );
  await assert.rejects(
    flight_catalog({ ...service, mesh_terrain: async (query) => ({
      ...(await service.mesh_terrain(query)), profile: { version: 2 },
    }) }),
  );
  let invalidate,
    task,
    refreshed = false;
  const worker = { postMessage: (m) => (task = m), terminate() {} };
  const stream = new FlightStream(service, {
    create_worker: () => worker,
    watch: (_, __, fn) => {
      invalidate = fn;
    },
    refresh: () => {
      refreshed = true;
    },
    on_error: assert.fail,
  });
  await stream.ready;
  stream.update(state, view, 0);
  await Promise.resolve();
  assert.equal(task.record.profile.version, 3);
  invalidate();
  assert.ok(refreshed);
  worker.onmessage({
    data: { id: task.id, code: task.record.short_code, mesh: {} },
  });
  assert.equal(stream.staging.length, 0);
  assert.equal(stream.cache.size, 0);
  assert.equal(stream.catalog, null);
});

test("v3 flight rides through unrelated writes and reloads only when flight content changes", async (t) => {
  let revision = 12, changed = false;
  const service = {
    mesh_inventory: async () => ({ ...summary, profile: v3, revision }),
    mesh_terrain: async (params) => {
      const plan = await api().mesh_terrain(params);
      if (changed && plan.level === 3) plan.tiles[0].sha256 = "b".repeat(64);
      return { ...plan, profile: v3, inventory_revision: revision - (plan.level === 3 ? 2 : 1) };
    },
  };
  const catalog = await flight_catalog(service);
  const file = catalog.records.get(root);
  assert.equal(file.sha256, record(root).sha256);
  assert.equal(file.inventory_epoch, undefined);
  const { mesh_query } = await import("@fracto/sdk/terrain/Profile.js");
  assert.equal(mesh_query(file), "?namespace=" + namespace + "&profile=3");
  for (const patch of [{ inventory_epoch: "new" }, { namespace: "b".repeat(32) }, { revision: 1 }])
    await assert.rejects(flight_catalog({ ...service, mesh_inventory: async () =>
      ({ ...summary, profile: v3, ...patch }) }), /changed/);

  t.mock.timers.enable({ apis: ["setTimeout"] });
  let refreshes = 0;
  const stop = watch_flight(service, catalog, () => refreshes++, 100);
  async function poll() {
    revision++;
    t.mock.timers.tick(100);
    await setImmediate();
  }
  await poll();
  assert.equal(refreshes, 0);
  changed = true;
  await poll();
  assert.equal(refreshes, 1);
  stop();
});

test("fixed validation keeps polling through successive inventory changes", async t=>{
  let revision=9;
  const service={...api(),mesh_inventory:async()=>({...summary,revision})};
  const catalog=await flight_catalog(service);
  const seen=[];
  t.mock.timers.enable({apis:["setTimeout"]});
  const stop=watch_flight(service,catalog,assert.fail,100,async next=>{
    seen.push(next.revision);
    return true;
  });
  for (revision of [10,11,12]) {
    t.mock.timers.tick(100);
    await setImmediate();
  }
  stop();
  assert.deepEqual(seen,[10,11,12]);
});

test("close flight streams bounded v3 blocks to level 10 and keeps incomplete parents", async () => {
  const plan = { ...(await api().mesh_terrain({ minimum_resolution: 2048 })), profile: v3 };
  const tree = { ...catalog, plan, blocks: new Map() };
  const resident = new Set(tree.records.keys());
  const camera = { ...state, altitude_world: 0.0002, position_re: -0.499, position_im: 0.499 };
  const choose = () => select_flight(tree, resident, camera, { ...view, budget: 2000000 });
  let parent = "03300";
  for (let level = 5; level < 10; level++) {
    const prefix = parent.slice(0, -2);
    assert(choose().discover.has(prefix));
    const service = { mesh_terrain: async (query) => {
      assert.equal(query.scope, 2 ** (2 - prefix.length));
      assert.equal(query.minimum_resolution, 1024);
      return { ...plan, level, inventory_revision: 12,
        refinements: [{ parent_short_code: parent, children: children(parent).map(record) }] };
    } };
    await assert.rejects(flight_block(service, { plan: { ...plan, inventory_epoch: "other" } }, prefix));
    tree.blocks.set(prefix, await flight_block(service, tree, prefix));
    const next = children(parent);
    for (const code of next.slice(0, 3)) resident.add(code);
    assert(codes(choose()).includes(parent));
    assert(choose().queue.includes(next[3]));
    resident.add(next[3]);
    parent = next[0];
    assert(codes(choose()).includes(parent));
  }
  assert.equal(choose().discover.size, 0);
});

test("triangle budgets include reflected terrain and grid, even after lowering the limit", () => {
  const roots = ["032", "033", "122", "123"];
  const middle = roots.flatMap(children);
  const all = [...roots, ...middle, ...middle.flatMap(children)];
  const tree = { roots, records: new Map(all.map((c) => [c, record(c)])) };
  let previous;
  let high;
  for (const budget of [...FLIGHT_BUDGETS].reverse()) {
    const selection = select_flight(tree, new Set(all),
      { ...state, position_re: 0, position_im: 0, altitude_world: 0.75 },
      { width: 4000, height: 3000, budget }, previous);
    previous = selection.split;
    const total = codes(selection).reduce((n, code) => n + 2 * (256 / flight_stride(code)) ** 2, 2);
    assert(selection.placements.some((p) => p.mirror_y));
    assert(selection.placements.some((p) => !p.mirror_y));
    assert(total <= budget);
    high ??= total;
    if (budget === 500000) assert(high > total);
  }
});

test("a mirrored destination gets level 10 before its parents, with a bounded cutout once the root arrives", async () => {
  const plan = { ...(await api().mesh_terrain({ minimum_resolution: 2048 })), profile: v3 };
  const tree = { ...catalog, plan, blocks: new Map() };
  const code = "0330000000";
  const camera = { ...state, altitude_world: 0.001, position_re: -0.499, position_im: -0.499 };
  const destination = {
    core: { x: -0.4995, y: -0.499 },
    octave: { x: -0.4985, y: -0.499 },
    magnitude: 0.001,
  };
  const service = {
    mesh_terrain: async (query) => {
      assert.equal(query.scope, 4 * 2 ** -8);
      assert.equal(query.focal_point_y, 0.499);
      return { ...plan, level: 10, tiles: [record(code)] };
    },
  };
  tree.focus = await flight_focus(service, tree, destination);
  const choose = (...loaded) => select_flight(tree, new Set(loaded), camera, {
    ...view, budget: 500000,
  });
  assert.equal(choose().queue[0], code);
  assert.deepEqual(codes(choose(code)), [code]);
  assert.deepEqual(codes(choose(root)), [root]);
  assert.deepEqual(choose(root, code).placements, [
    { code, mirror_y: true },
    { code: root, mirror_y: true, cutouts: [code] },
  ]);
  await assert.rejects(flight_focus(service, {plan: {...plan, inventory_epoch: "other"}}, destination));
});

test("mesh storage keys follow content across revisions and reject corrupt files", async () => {
  const tile = { ...record(root), profile: v3, namespace };
  const key = mesh_cache_key(tile);
  assert.deepEqual(mesh_cache_key({ ...tile, inventory_revision: 123 }), key);
  for (const change of [
    { sha256: "b".repeat(64) },
    { namespace: "b".repeat(32) },
    { profile: {version: 99} },
    { short_code: "032" },
  ]) assert.notDeepEqual(mesh_cache_key({ ...tile, ...change }), key);
  let removed;
  const corrupt = {
    read: async () => new ArrayBuffer(16),
    remove: (key) => { removed = key; },
  };
  assert.equal(await cached_mesh(tile, decode_flight_mesh, corrupt), null);
  assert.deepEqual(removed, key);
  // No IndexedDB in Node. Storage failure never breaks the network path.
  assert.equal(await mesh_storage.read(key), undefined);
  await mesh_storage.save(key, new ArrayBuffer(8));
});

test("prepared terrain round trips both grids and rejects damaged or mismatched entries", async () => {
  let entry;
  const storage = { prepared: async (_, value) => (entry = value ?? entry) };
  for (const [code, stride] of [["033", 4], ["0330000000", 1]]) {
    const tile = { ...record(code), namespace, profile: v3 };
    const grid = (stride) => ({
      stride,
      elevation: new Float32Array(257 ** 2).fill(0.25),
      masks: new Uint8Array((256 / stride + 1) ** 2).fill(2),
    });
    const mesh = {
      metadata: { short_code: code, namespace, profile: v3 },
      relief: grid(stride),
      fallback: grid(stride * 2),
      validity: new Uint8Array(8257).fill(1),
      pixels: new Uint8ClampedArray(256 * 256 * 4).fill(123),
    };
    await save_prepared(tile, mesh, storage);
    assert.deepEqual(await read_prepared(tile, storage), mesh);
    assert.equal(await read_prepared({ ...tile, sha256: "a".repeat(64) }, storage), null);
    entry.bytes[entry.bytes.length - 1] ^= 1;
    assert.equal(await read_prepared(tile, storage), null);
  }
});

test("offscreen worker results bypass the frame budget and promote when visible", async (t) => {
  const pending = [];
  const worker = { postMessage: (msg) => pending.push(msg), terminate() {} };
  const stream = new FlightStream(api(), {
    use_storage: true, create_worker: () => worker,
    on_error: assert.fail, refresh: assert.fail,
  });
  t.after(() => stream.dispose());
  await stream.ready;
  stream.queue = [root];
  stream.wanted.set(root, Infinity);
  stream.pump();
  const mesh = { metadata: { namespace, profile: v3, short_code: root } };
  worker.onmessage({ data: { id: pending[0].id, code: root, hit: true, mesh } });
  assert.equal(stream.prefetched.get(root), mesh);
  assert.equal(stream.staging.length, 0);
  stream.select(state, view);
  assert.equal(stream.staging[0].mesh, mesh);
  assert.equal(stream.prefetched.size, 0);
  assert.equal(pending.length, 1);
});

test("persistent hits avoid fetch, misses use one read, stale lookups do nothing", async (t) => {
  for (const hit of [true, false]) {
    let reads = 0;
    const pending = [];
    const worker = { postMessage: (msg) => pending.push(msg), terminate() {} };
    const stream = new FlightStream({
      ...api(),
      mesh_file: async () => { reads++; return new ArrayBuffer(42); },
    }, {
      use_storage: true,
      create_worker: () => worker,
      on_error: assert.fail,
      refresh: assert.fail,
    });
    t.after(() => stream.dispose());
    await stream.ready;
    stream.update(state, view, 0);
    const lookup = pending.shift();
    assert.equal(lookup.lookup, true);
    assert.equal(reads, 0);
    const reply = (extra) => worker.onmessage({
      data: { id: lookup.id, code: root, ...extra },
    });
    if (!hit) {
      reply({ miss: true });
      await setImmediate();
      const network = pending.shift();
      assert.equal(network.bytes.byteLength, 42);
      assert.equal(network.lookup, false);
    }
    reply({ hit, mesh: {} });
    reply({ miss: true });
    assert.equal(reads, hit ? 0 : 1);
    assert.equal(stream.stats(state).networkReads, reads);
    assert.equal(stream.stats(state).cacheHits, hit ? 1 : 0);
    assert.equal(stream.staging.length, 1);
  }
});

test("prefetch covers both lobes between waypoints at every torch destination", async () => {
  const plan = { ...(await api().mesh_terrain({ minimum_resolution: 2048 })), profile: v3 };
  for (const layout of WORLD_LAYOUTS) for (const ring of layout.rings) {
    for (const destination of ring.emblems) {
      const { sample } = destination_plan(destination);
      const level = Math.min(10, Math.ceil(Math.log2(8 / destination.magnitude)));
      const path = new Set();
      for (let i = 0; i < 384; i++) {
        const { position_re, position_im } = sample({
          elapsed_seconds: (i + 0.5) * DEFAULT_FLIGHT_PLAN.period_seconds / 384,
        });
        path.add(tile_code_for_point(position_re, position_im, level));
      }
      const records = new Map([...path].map(code => [code, record(code)]));
      const service = {
        mesh_terrain: async query => {
          const edge = 4 / 2 ** level;
          const span = query.minimum_resolution / 256;
          assert.equal(query.scope, edge * span);
          assert(span <= 12);
          const tiles = new Map();
          for (let x = -span / 2; x <= span / 2; x++)
            for (let y = -span / 2; y <= span / 2; y++) {
              const code = tile_code_for_point(query.focal_point_x + x * edge,
                query.focal_point_y + y * edge, level);
              if (code) tiles.set(code, record(code));
            }
          return { ...plan, level, tiles: [...tiles.values()] };
        },
      };
      const focus = await flight_focus(service, { plan, records }, destination);
      const route = route_meshes(destination, focus);
      const manifest = flight_manifest(destination);
      assert(manifest, destination.code);
      assert.deepEqual(manifest.query, flight_window(destination).query);
      assert.equal(manifest.level, level);
      assert.equal(manifest.codes.length, new Set(manifest.codes).size);
      assert(manifest.codes.length <= 208);
      for (const [i,code] of manifest.codes.entries()) {
        let parent=code.slice(0,-1);
        while (parent && !manifest.codes.includes(parent)) parent=parent.slice(0,-1);
        assert.equal(manifest.parents[i],manifest.codes.indexOf(parent));
      }
      for(const limit of FLIGHT_BUDGETS) {
        const policy=manifest.budgets[limit];
        assert(policy.peak>0 && policy.peak<=limit);
        assert(policy.gpuBytes>0);
        for(const code of manifest.codes)
          assert([1,2,4,8].includes(policy.strides[code.length]));
      }
      const layers = manifest.layers.map(layer => layer.map(([code]) => code));
      assert(layers.flat().length + 12 <= 176);
      for (const layer of layers) {
        assert.equal(new Set(layer).size, layer.length);
        assert.deepEqual(new Set(layer), new Set(layers.at(-1).map(code => code.slice(0, layer[0].length))));
      }
      assert.deepEqual(new Set(ordered_route(destination, focus)), new Set(route), destination.code);
      assert.equal(new Set(route).size, route.length);
      assert(route.length + 12 <= 176);
      for (const code of path) assert(route.includes(code), destination.code + "/" + code);
    }
  }
});

test("W7-N1a loads verified parents, ignores missing levels and falls back for edited orbits", async () => {
  const d = WORLD_LAYOUTS.flatMap(l => l.rings.flatMap(r => r.emblems)).find(d => d.code === "W7-N1a");
  const m = flight_manifest(d);
  assert.deepEqual(m.layers.map(l => l.length), [8,23,83]);
  assert.equal(flight_manifest({...d, magnitude: d.magnitude * 2}), undefined);
  const plan = await api().mesh_terrain({ minimum_resolution: 2048 });
  const tree = {plan, levels:[7,9]};
  const layer = m.layers[0];
  const source = {mesh_terrain: async q => {
    assert.equal(q.minimum_resolution, m.query.minimum_resolution / 4);
    return {...plan, level: 7, tiles: layer.map(([code]) => record(code)).reverse()};
  }};
  const parents = await flight_layer(source, tree, m, layer);
  assert.deepEqual([...parents.keys()], layer.map(([code]) => code));
  assert.equal((await flight_layer({}, tree, m, m.layers[1])).size, 0);
  await assert.rejects(flight_layer({mesh_terrain: async q =>
    ({...await source.mesh_terrain(q), inventory_epoch:"old"})},tree,m,layer), /inventory changed/);
});

test("progressive layers clip only resident descendants and respect both hemispheres", () => {
  const fine = "033000000", middle = fine.slice(0,8), coarse = fine.slice(0,7);
  const tile = code => [code, {...record(code), x:-0.499, y:0.499}];
  const tree = {...catalog, focus: new Map([tile(fine)]), route:[fine],
    layers: new Map([tile(middle),tile(coarse)])};
  for (const mirror_y of [false,true]) {
    const camera = {...state, altitude_world:0.02, position_re:-0.499, position_im:mirror_y ? -0.499 : 0.499};
    const select = (...codes) => select_flight(tree,new Set(codes),camera,{...view,budget:500000});
    assert.equal(select().queue[0], fine);
    assert(select().queue.indexOf(coarse) < select().queue.indexOf(middle));
    assert.deepEqual(select(root,coarse).placements, [
      {code:coarse,mirror_y},{code:root,mirror_y,cutouts:[coarse]},
    ]);
    assert.deepEqual(select(root,coarse,fine).placements[1].cutouts,[fine]);
    assert.deepEqual(select(root,coarse,middle,fine).placements, [
      {code:fine,mirror_y},{code:middle,mirror_y,cutouts:[fine]},
      {code:coarse,mirror_y,cutouts:[middle]},{code:root,mirror_y,cutouts:[coarse]},
    ]);
  }
});

test("route files queue before they enter view without adding draws or repeating warm files", () => {
  const upcoming = ["0333333333", "0330000000"];
  const tree = { ...catalog, route: upcoming };
  const select = resident => select_flight(tree, resident, state, { ...view, budget: 2000000 });
  const cold = select(new Set());
  assert.deepEqual(cold.queue, [root, ...upcoming]);
  assert.deepEqual(cold.placements, []);
  const warm = select(new Set(upcoming));
  assert.deepEqual(warm.queue, [root]);
  assert.deepEqual(warm.placements, []);
  assert(upcoming.every(code => warm.wanted.has(code)));
});

test("destination overlaps world reads but waits for validation before the first download", async (t) => {
  const inventory = Promise.withResolvers();
  let requested = 0;
  const files = [];
  const stream = new FlightStream({
    mesh_inventory: () => inventory.promise,
    mesh_terrain: async (query) => {
      const plan = await api().mesh_terrain(query);
      if (query.scope === 4) return plan;
      requested++;
      return {
        ...plan,
        inventory_revision: requested === 1 ? 8 : 9,
        level: 10,
        tiles: [record("0330000000")],
      };
    },
    mesh_file(code) {
      files.push(code);
      return new Promise(() => {});
    },
  }, {
    use_storage: false,
    create_worker: () => ({ terminate() {} }),
    initialView: () => ({ state, size: view }),
    watch: () => () => {},
    refresh: assert.fail,
    on_error: assert.fail,
  });
  t.after(() => stream.dispose());
  stream.settings({
    mode: "auto", budget: 2000000,
    destination: {
      core: { x: -0.4995, y: 0.499 },
      octave: { x: -0.4985, y: 0.499 },
      magnitude: 0.001,
    },
  });
  await setImmediate();
  assert.equal(requested, 1);
  assert.deepEqual(files, []);
  inventory.resolve(summary);
  await stream.ready;
  await setImmediate();
  assert.equal(requested, 2);
  assert.deepEqual(stream.catalog.route, ["0330000000"]);
  assert(files.length > 0 && files.length <= 4);
});

test("a saved layout probes IndexedDB before any server reply and validates missing files before download", async t=>{
  const destination=WORLD_LAYOUTS.flatMap(l=>l.rings.flatMap(r=>r.emblems)).find(d=>d.code==="W4-F1b");
  const manifest=flight_manifest(destination);
  const code=manifest.codes[0];
  const world=await flight_catalog(api());
  const file={...record(code),namespace,profile:v3};
  const snapshot=save_layout(manifest,{...world,focus:new Map([[code,file]])});
  assert.equal(restore_layout(manifest,{...snapshot,layout:"obsolete"}),null);
  assert.equal(restore_layout(manifest,{...snapshot,files:[[root,"bad"]]}),null);
  const gate=Promise.withResolvers();
  const probes=[],reads=[],writes=[];
  const worker={postMessage:m=>probes.push(m),terminate(){}};
  const stream=new FlightStream({
    ...api(),flightSource:"lab-a",
    mesh_inventory:()=>gate.promise,
    mesh_terrain:async q=>q.scope===4?api().mesh_terrain(q):{
      ...world.plan,level:10,tiles:[{...file,sha256:"f".repeat(64)}],
    },
    mesh_file:async (c,options)=>{reads.push([c,options.identity.sha256]);return new ArrayBuffer(1);},
  },{
    use_storage:true,create_worker:()=>worker,
    planStore:{async plan(key,value){
      assert.deepEqual(key,["lab-a","W4-F1b"]);
      if(value) writes.push(value);
      return snapshot;
    }},
    watch:()=>()=>{},on_error:assert.fail,refresh:assert.fail,
  });
  t.after(()=>stream.dispose());
  stream.settings({mode:"auto",budget:2000000,destination});
  await setImmediate();
  assert(stream.cachedStart);
  const old=probes.find(m=>m.record.short_code===code);
  assert(old.lookup);
  worker.onmessage({data:{id:old.id,code,miss:true}});
  assert.deepEqual(reads,[]);
  gate.resolve({...summary,levels:[{level:3,ready:1},{level:10,ready:1}]});
  await stream.validation;
  assert.equal(writes.length,1);
  const latest=probes.find(m=>m.record.sha256==="f".repeat(64));
  assert(latest.lookup);
  worker.onmessage({data:{id:old.id,code,hit:true,mesh:{}}});
  assert.equal(stream.staging.length,0);
  worker.onmessage({data:{id:latest.id,code,miss:true}});
  assert.deepEqual(reads,[[code,"f".repeat(64)]]);
  assert.equal(probes.filter(m=>m.record.short_code===root).length,1);
});

test("an offline fixed loop can use its saved layout without downloading stale identities", async t=>{
  const destination=WORLD_LAYOUTS.flatMap(l=>l.rings.flatMap(r=>r.emblems)).find(d=>d.code==="W4-F1b");
  const manifest=flight_manifest(destination);
  const world=await flight_catalog(api());
  const snapshot=save_layout(manifest,world);
  const probes=[];
  const stream=new FlightStream({...api(),
    mesh_inventory:async()=>{throw Error("Offline");},
    mesh_file:assert.fail,
  },{
    create_worker:()=>({postMessage:m=>probes.push(m),terminate(){}}),
    planStore:{plan:async()=>snapshot},use_storage:true,
    refresh:assert.fail,on_error:assert.fail,
  });
  t.after(()=>stream.dispose());
  stream.settings({destination,budget:2000000});
  await stream.validation;
  await setImmediate();
  assert(stream.cachedStart && stream.validationFailed);
  assert(probes.some(p=>p.record.short_code===root));
  assert.equal(stream.networkReads,0);
  stream.settings({budget:2000000});
  assert(!stream.fixed);
});

test("fixed clipping never restores a parent underneath an absent child",()=>{
  const codes=[root,...quartet,fine[0]];
  const manifest={codes,parents:[-1,0,0,0,0,1],budgets:{500000:{strides:{3:4,4:4,5:2}}}};
  const cache=new Map(codes.map(code=>[code,{set_stride(n){this.stride=n;},set_cutouts(_,c){this.holes=c;}}]));
  const tiles=assemble_layout(manifest,cache,500000);
  assert(!tiles.some(p=>p.code===root));
  assert.deepEqual(cache.get(quartet[0]).holes,[fine[0]]);
  cache.delete(quartet[0]);
  assert(!assemble_layout(manifest,cache,500000).some(p=>p.code===root));
});

test("W6-N1a draws only level 9 during startup and never fills a missing route cell with scenery", () => {
  const destination = WORLD_LAYOUTS.flatMap(l => l.rings.flatMap(r => r.emblems))
    .find(d => d.code === "W6-N1a");
  const m = flight_manifest(destination);
  const route = m.layers.at(-1).map(([code]) => code);
  assert.equal(route.length, 53);
  const tile = () => ({set_stride() {}, set_cutouts(_, holes) { this.holes = holes; }});
  const cache = new Map(m.codes.filter(c => c.length < 9).map(c => [c, tile()]));
  assert.deepEqual(assemble_layout(m, cache, 2000000, true), []);
  cache.set(route[0], tile());
  assert.deepEqual(assemble_layout(m, cache, 2000000, true).map(t => t.code), [route[0]]);
  for (const {code, tile} of assemble_layout(m, cache, 2000000)) {
    for (const fine of route.slice(1)) {
      if (fine.startsWith(code))
        assert(tile.holes.some(hole => fine.startsWith(hole)), fine);
    }
  }
});

test("reserved terrain returns no height on either side of the equator", () => {
  const mesh = dualGrid("010", 1);
  const { left, right, top, bottom } = mesh.metadata.bounds;
  const tile = new MeshFlightTerrain({
    placements: [false, true].map(mirror_y => ({ mesh, mirror_y, stride: 4 })),
  });
  for (const mirror of [false, true]) {
    tile.set_cutouts(mirror, ["0100"]);
    const im = (mirror ? -1 : 1) * (3 * top + bottom) / 4;
    assert.equal(tile.height_at((3 * left + right) / 4, im), null);
    assert.notEqual(tile.height_at((left + 3 * right) / 4, im), null);
  }
  tile.dispose();
});

test("late intermediate layers cannot leak into the next flight", async (t) => {
  const d = WORLD_LAYOUTS.flatMap(l => l.rings.flatMap(r => r.emblems)).find(d => d.code === "W7-N1a");
  const manifest = flight_manifest(d);
  const pending = [];
  const stream = new FlightStream({
    ...api(),
    mesh_terrain: async (query, {signal}) => {
      const seed = await api().mesh_terrain(query);
      if (query.scope === 4) return seed;
      const layer = manifest.layers.find(a =>
        query.minimum_resolution === manifest.query.minimum_resolution / 2 ** (9 - a[0][0].length));
      const plan = {...seed, level: layer[0][0].length, tiles: layer.map(([code]) => record(code))};
      if (plan.level === 9) return plan;
      return new Promise(resolve => pending.push({signal, finish: () => resolve(plan)}));
    },
  }, {
    create_worker: () => ({terminate() {}}),
    watch: () => () => {},
    refresh: assert.fail,
    on_error: assert.fail,
  });
  t.after(() => stream.dispose());
  await stream.ready;
  stream.settings({destination: d, mode: "auto", budget: 2000000});
  await setImmediate();
  assert.equal(pending.length, 2);
  assert.equal(stream.catalog.route.length, 83);
  pending[0].finish();
  await setImmediate();
  assert.equal(stream.catalog.layers.size, 8);
  assert.deepEqual(stream.queue.slice(0, 83), stream.catalog.route);
  stream.settings({mode: "auto", budget: 2000000});
  assert(pending[1].signal.aborted);
  pending[1].finish();
  await setImmediate();
  assert.equal(stream.catalog.layers.size, 0);
  assert.equal(stream.catalog.route.length, 0);
});

test("changing destinations aborts outstanding prefetch and ignores late plans", async (t) => {
  const plans = [];
  const service = {
    mesh_inventory: async () => ({ ...summary, profile: v3 }),
    mesh_terrain: async query => {
      const seed = { ...(await api().mesh_terrain(query)), profile: v3 };
      if (query.scope === 4) return seed;
      return new Promise(resolve => plans.push(code => resolve({
        ...seed, level: 10, tiles: [record(code)],
      })));
    },
  };
  const stream = new FlightStream(service, {
    use_storage: true,
    create_worker: () => ({ postMessage() {}, terminate() {} }),
    watch: () => () => {},
    refresh: assert.fail,
    on_error: assert.fail,
  });
  t.after(() => stream.dispose());
  await stream.ready;
  const destination = {
    core: { x: -0.4995, y: 0.499 },
    octave: { x: -0.4985, y: 0.499 },
    magnitude: 0.001,
  };
  const choose = async () => {
    stream.settings({ destination: {...destination}, budget: 2000000 });
    await setImmediate();
  };
  await choose();
  await choose();
  plans[1]("0330000000");
  await setImmediate();
  plans[0]("0330000001");
  await setImmediate();
  assert.deepEqual(stream.catalog.route, ["0330000000"]);
  stream.update(state, view, 0);
  const task = stream.active.get("0330000000");
  assert(task);
  assert(stream.active.size <= 4);
  assert.equal(stream.stats(state).routeTotal, 1);
  await choose();
  assert(task.signal.aborted);
  assert.equal(stream.stats(state).routeTotal, 0);
  plans[2]("0330000000");
});

test("a confirmed empty cache skips initial probes once with four transfers at most", async (t) => {
  const probes = [], reads = [];
  const stream = new FlightStream({
    ...api(),
    mesh_file(code) {
      reads.push(code);
      return new Promise(() => {});
    },
  }, {
    use_storage: true,
    create_worker: () => ({ postMessage: msg => probes.push(msg), terminate() {} }),
    on_error: assert.fail,
    refresh: assert.fail,
  });
  t.after(() => stream.dispose());
  await stream.ready;
  stream.emptyAtStart = true;
  stream.queue = [root, ...quartet];
  stream.pump();
  assert.deepEqual(reads, stream.queue.slice(0, 4));
  assert.equal(probes.length, 0);
  stream.active.get(root).abort();
  stream.active.delete(root);
  stream.pump();
  assert.equal(probes.length, 1);
  assert.equal(probes[0].record.short_code, root);
  assert.deepEqual(reads, stream.queue);
});

test("fixed layouts retry a lost connection only once and reject integrity errors immediately", async t => {
  for (const [error, attempts] of [[new TypeError("Disconnected"), 2], [Error("Bad digest"), 1]]) {
    const stream = new FlightStream({
      ...api(),
      mesh_file: async () => { throw error; },
    }, {
      use_storage: false,
      create_worker: () => ({postMessage: assert.fail, terminate() {}}),
      on_error: assert.fail, refresh: assert.fail,
    });
    t.after(() => stream.dispose());
    await stream.ready;
    stream.fixed = true;
    stream.queue = [root];
    stream.pump();
    await setImmediate();
    assert.equal(stream.networkReads, attempts);
    assert(stream.failures.has(root));
    assert.equal(stream.active.size, 0);
  }
});

test("cache hits pass four stalled downloads and workers share the probes", async (t) => {
  const workers = [], probes = [], reads = [];
  const stream = new FlightStream({
    ...api(),
    mesh_file(code) {
      reads.push(code);
      return new Promise(() => {});
    },
  }, {
    use_storage: true,
    worker_count: 2,
    create_worker() {
      const worker = {
        postMessage(message) {
          probes.push({ worker, message });
        },
        terminate() { this.stopped = true; },
      };
      workers.push(worker);
      return worker;
    },
    on_error: assert.fail,
    refresh: assert.fail,
  });
  t.after(() => stream.dispose());
  await stream.ready;
  stream.queue = Array.from({ length: 24 }, (_, i) => i.toString(4).padStart(3, "0"));
  for (const code of stream.queue)
    stream.catalog.records.set(code, { short_code: code });
  stream.pump();
  assert.equal(probes.length, 16);
  assert.notEqual(probes[0].worker, probes[1].worker);
  const reply = (i, result) => {
    const { worker, message } = probes[i];
    worker.onmessage({ data: { id: message.id, code: message.record.short_code, ...result } });
  };
  for (let i = 0; i < 20; i++) reply(i, { miss: true });
  assert.deepEqual(reads, stream.queue.slice(0, 4));
  reply(20, { hit: true, mesh: {}, decodeMs: 7, reliefMs: 3 });
  const stats = stream.stats(state);
  assert.equal(stats.hitRate, 20);
  assert.deepEqual(stats.pending, [3, 16, 4, 0, 1]);
  assert.deepEqual(stats.costs.slice(0, 2), [7, 3]);
  stream.dispose();
  assert(workers.every(worker => worker.stopped));
});

test("frame pressure limits installation and still allows progress", () => {
  const stream = Object.create(FlightStream.prototype);
  Object.assign(stream, {
    staging: Array(6).fill({}), governor: { tier: 2 }, lastFrame: 0,
    lastInstall: -Infinity, install() {}, pump() {}, average: () => 4,
  });
  stream.drain(16);
  assert.equal(stream.staging.length, 5);
  stream.drain(46);
  assert.equal(stream.staging.length, 5);
  stream.drain(76);
  assert.equal(stream.staging.length, 4);
  stream.governor.tier = 0;
  stream.drain(92);
  assert.equal(stream.staging.length, 4);
});
