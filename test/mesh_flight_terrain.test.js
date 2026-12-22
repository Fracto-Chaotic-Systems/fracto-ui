import { PerspectiveCamera, Vector3 } from "three";
import { apply_mesh_flight_camera } from "../src/pages/games/meshflight/MeshFlightCamera.js";
import test from "node:test";
import assert from "node:assert/strict";
import {
  flight_catalog,
  horizon_peak,
  select_flight,
} from "../src/pages/games/meshflight/MeshFlightSelection.js";
import { FlightStream } from "../src/pages/games/meshflight/MeshFlightStream.js";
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
  await assert.rejects(api.mesh_file("033000"));
  await assert.rejects(api.mesh_file("../mesh-work"));
  assert.equal(calls.length, 3);
  for (const { url, options } of calls) {
    assert(url.startsWith("http://10.0.0.182:3000/api/tiles/"));
    assert.equal(options.method, "GET");
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
  }
});

const namespace = "a".repeat(32);
const summary = { namespace, inventory_epoch: "epoch", revision: 9 };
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
    heights: new Float32Array(66049).fill(0.3),
    validity,
    pixels: new Uint8Array(256 * 256 * 4),
  };
  reply(pending[1], { mesh });
  await step(360);
  assert.equal(stream.active.size, 4);
  assert(Math.abs(stream.height_at(-0.375, 0.375) - 0.75) < 1e-6);
  stream.settings({ mode: "3", side: "topside", angle: 0 });
  await step(480);
  assert(Math.abs(stream.height_at(-0.375, 0.375) - 0.25) < 1e-6);
  assert(requests.slice(2).every((r) => r.signal.aborted));
  assert.equal(stream.height_at(-0.375, -0.375), null);
  stream.dispose();
  assert(stopped);
  assert.equal(stream.group.children.length, 0);
});
