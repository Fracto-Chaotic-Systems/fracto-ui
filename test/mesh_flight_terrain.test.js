import {
  flight_relief,
  relief_preferences,
} from "../src/pages/games/meshflight/MeshFlightRelief.js";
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
import { INITIAL_FLIGHT_STATE } from "../src/pages/games/flight/FlightState.js";
import { window_layout } from "@fracto/sdk/terrain/Window.js";
import { TERRAIN_MESH_PROFILE_V2 } from "@fracto/sdk/terrain/Profile.js";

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
  lab_flight_reader,
} from "../src/pages/games/meshflight/MeshFlightSource.js";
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
  profile: TERRAIN_MESH_PROFILE_V2,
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
        profile: TERRAIN_MESH_PROFILE_V2,
        boundary_policy: "neighbor-halo-v1",
        level,
        tiles: (level === 3 ? [root] : quartet).map(record),
        refinements: [{ children: (level === 3 ? quartet : fine).map(record) }],
      };
    },
  };
}

test("two compatible read-only plans supply 3-5, rejecting revision drift and conflicting bytes", async () => {
  const a = api(),
    result = await flight_catalog(a);
  assert.deepEqual(result.roots, [root]);
  assert.equal(result.records.size, 9);
  await assert.rejects(
    flight_catalog({
      ...a,
      mesh_inventory: async () => ({ ...summary, revision: 10 }),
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
      profile: TERRAIN_MESH_PROFILE_V2,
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
  await step(360);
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
  await step(370);
  assert.equal(stream.height_at(-0.375, 0.375), 0.5);
  assert.equal(requests.length, reads);
  assert.equal(stream.vertical, 1.5);
  stream.settings({ mode: "3", side: "topside", angle: 0 });
  await step(480);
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
      profile: TERRAIN_MESH_PROFILE_V2,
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
  histogram,
  level_palettes,
  map_tones,
  palette,
} from "../scripts/flight_tones.mjs";
import { validate_tone_index } from "../src/pages/games/meshflight/MeshFlightTones.js";

test("the tone window includes the second ring and reflects both rows below the axis", () => {
  const tile = (n) =>
    histogram({
      patterns: [0, 1, -2, -2147483648],
      iterations: [n, n + 10, -n - 20, NaN],
    });
  const grid = new Map([
    ["0/0", tile(1)],
    ["4/4", tile(2)],
    ["5/4", tile(3)],
  ]);
  const direct = palette(grid, 8, 0, 0, 5);
  assert.deepEqual(Object.keys(direct[0]), ["_1", "_2"]);
  assert.deepEqual(Object.keys(direct[1]), ["_21", "_22"]);
  assert.deepEqual(Object.keys(direct[2]), ["_11", "_12"]);
  const reflected = new Map([
    ["0/2", tile(2)],
    ["0/3", tile(3)],
    ["0/1", tile(1)],
  ]);
  const explicit = new Map([...reflected, ["0/4", tile(3)], ["0/5", tile(2)]]);
  assert.deepEqual(
    palette(reflected, 4, 0, 1, 5),
    palette(explicit, 8, 0, 1, 5),
  );
});

test("shared 5x5 tone maps agree along both axes and four-way corners for every category", () => {
  const tiles = new Map();
  for (const code of ["000", "001", "002", "003", "010", "020"]) {
    const patterns = new Int32Array(65536),
      iterations = new Float64Array(65536);
    for (let i = 0; i < 65536; i++) {
      const x = i % 256,
        y = i >> 8;
      patterns[i] = [0, 2, -3][((x % 255) + (y % 255)) % 3];
      iterations[i] =
        x === 0 || x === 255 || y === 0 || y === 255 ? 50 : Number(code) + 1;
    }
    tiles.set(code, { patterns, iterations });
  }
  const maps = level_palettes(tiles, 3);
  const [a, b, c, d] = ["000", "001", "002", "003"].map(
    (k) => map_tones(tiles.get(k), maps(k)).blended,
  );
  for (let i = 0; i < 256; i++) {
    assert.equal(a[256 * i + 255], b[256 * i]);
    assert.equal(a[65280 + i], c[i]);
    assert.equal(b[65280 + i], d[i]);
    assert.equal(c[256 * i + 255], d[256 * i]);
  }
  assert.equal(a[65535], d[0]);
  assert.notEqual(a[0], 0);
});

test("preview checks hidden contributors and rejects mismatched or incomplete indexes", () => {
  const plan = { namespace: "v2", inventory_epoch: "A", inventory_revision: 2 };
  const a = { namespace: "v2", short_code: "010", sha256: "first" },
    b = { ...a, short_code: "01001", sha256: "second" };
  const catalog = { plan, records: new Map([[a.short_code, a]]) };
  const plans = [{ ...plan, level: 5, tiles: [b] }];
  validate_tone_index(catalog, plans, [a, b]);
  for (const bad of [
    [a],
    [a, a],
    [a, { ...b, sha256: "changed" }],
    [{ ...a, namespace: "other" }, b],
  ])
    assert.throws(() => validate_tone_index(catalog, plans, bad));
  assert.throws(() =>
    validate_tone_index(
      catalog,
      [{ ...plans[0], inventory_revision: 3 }],
      [a, b],
    ),
  );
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
    preview_tones: assert.fail,
    mesh_file: async () => new ArrayBuffer(1),
  };
  await assert.rejects(
    flight_catalog({
      ...service,
      mesh_inventory: async () => ({ ...summary, profile: undefined }),
    }),
  );
  await assert.rejects(
    flight_catalog({ ...service, mesh_terrain: api().mesh_terrain }),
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
