import { TERRAIN_MESH_PROFILE_V2 } from "@fracto/sdk/terrain/Profile.js";
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createHash } from "node:crypto";
import {
  create_window_reader,
  window_layout,
} from "@fracto/sdk/terrain/Window.js";
import { window_source_json } from "@fracto/sdk/terrain/WindowWork.js";
import { build_browser_mesh } from "@fracto/sdk/terrain/BrowserMesh.js";
import { encode_window_mesh } from "@fracto/sdk/terrain/Cache.js";
import { terrain_pixels_v2 } from "@fracto/sdk/terrain/TonePixels.js";
import {
  flight_topology,
  flight_sample,
} from "@fracto/sdk/terrain/FlightSurface.js";
import {
  decode_preview_mesh,
  paint_preview_tile,
} from "../src/pages/tiles/MeshTilePreviewData.js";
import MeshFlightTerrain, {
  decode_flight_mesh,
  flight_bounds,
} from "../src/pages/games/meshflight/MeshFlightTerrain.js";
import MeshGenerator from "../src/pages/tiles/MeshGenerator.js";
import SimulatorMeshTextures from "../src/pages/assets/SimulatorMeshTextures.js";
import SimulatorTerrainSurface from "../src/pages/assets/SimulatorTerrainSurface.js";
import { weld_terrain_edges } from "../src/pages/assets/SimulatorTerrainTransitions.js";

const source = Array.from({ length: 256 }, (_, x) =>
  Array.from({ length: 256 }, (_, y) => [(x % 3) - 1, 10 + y]),
);
source[0][0] = null;
const read = create_window_reader({
  source_generation: "c7",
  retain_json: true,
  has: () => true,
  read_tile: (c) =>
    c === "02"
      ? source
      : Array.from({ length: 256 }, () => Array(256).fill([0, 300])),
});
const window = await read("02");
const { compressed } = encode_window_mesh(window);
const identity = {
  profile: TERRAIN_MESH_PROFILE_V2,
  short_code: "02",
  namespace: window.metadata.namespace,
  sha256: createHash("sha256").update(compressed).digest("hex"),
};
const policy = "neighbor-halo-v1";
const close = (actual, expected) =>
  assert.ok(
    Number.isFinite(actual) && Math.abs(actual - expected) < 1e-7,
    actual + " != " + expected,
  );

test("v2 generator checks the whole profile and separates upload and storage receipts", async () => {
  let payload = JSON.parse(window_source_json(window));
  const task = {
    token: "window-claim",
    profile: payload.profile,
    work_version: payload.work_version,
    metadata: payload.metadata,
    source_sha256: payload.metadata.source_sha256,
    window_sha256: payload.metadata.window_sha256,
  };
  async function run(claim, corrupt = false) {
    const done = Promise.withResolvers(),
      states = [];
    const generator = new MeshGenerator({
      profile: () => true,
      notify: (state) => {
        states.push(state);
        if (["retry", "savedTile", "incompatible"].includes(state.stage))
          done.resolve(state);
      },
      worker: () => ({
        terminate() {},
        async postMessage({ id, tile, metadata, preview }) {
          const result = await build_browser_mesh(tile, metadata, { preview });
          this.onmessage({ data: { id, ...result } });
        },
      }),
      request: async (path, method, signal, body, version) => {
        if (path === "claim") {
          assert.equal(version, payload.work_version);
          return claim;
        }
        if (path.endsWith("/source")) return payload;
        if (path.endsWith("/result")) {
          const submitted = createHash("sha256")
            .update(new Uint8Array(body))
            .digest("hex");
          return {
            submitted_sha256: corrupt ? "0".repeat(64) : submitted,
            submitted_bytes: body.byteLength,
            source_sha256: task.source_sha256,
            window_sha256: task.window_sha256,
            sha256: identity.sha256,
            bytes: compressed.length,
          };
        }
      },
    });
    generator.start(false,payload.work_version);
    try {
      return { state: await done.promise, states };
    } finally {
      generator.stop();
    }
  }
  assert.equal(
    (await run({ ...task, profile: { ...task.profile, palette: "other" } }))
      .state.stage,
    "incompatible",
  );
  assert.equal(
    (await run({ ...task, work_version: 1 })).state.stage,
    "incompatible",
  );
  const { state, states } = await run(task);
  assert.equal(state.stage, "savedTile");
  assert.equal(
    states.find((s) => s.stage === "building").frame.tile,
    payload.tiles["02"],
  );
  assert.equal((await run(task, true)).state.stage, "retry");
  payload=JSON.parse(window_source_json(await create_window_reader_v3({
    source_generation:"op",retain_json:true,has:c=>c==="000",read_tile:()=>source,
  })("000")));
  Object.assign(task,{profile:payload.profile,work_version:3,metadata:payload.metadata,source_sha256:payload.metadata.source_sha256,window_sha256:payload.metadata.window_sha256});
  const result=await run(task);
  assert.equal(result.state.stage,"savedTile");
  assert.ok(result.states.find(s=>s.stage==="uploading").frame.geometry.positions.length);
  assert.equal((await run({...task,work_version:2})).state.stage,"incompatible");
});

test("a partial selection keeps the stored texture key for GPU-only entries", () => {
  const textures = new SimulatorMeshTextures();
  const plan = {
    namespace: identity.namespace,
    profile: TERRAIN_MESH_PROFILE_V2,
    boundary_policy: policy,
    tiles: [identity, { short_code: "03", sha256: "a".repeat(64) }],
  };
  const key = textures.key_for(plan);
  textures.key = key;
  textures.cache.set(identity.sha256, "cached");
  const available = [{ tile: identity, mesh: { metadata: window.metadata } }];
  assert.equal(textures.prepare(available, plan), key);
  assert.equal(textures.cache.get(identity.sha256), "cached");
  plan.tiles[0] = { ...identity, sha256: "b".repeat(64) };
  assert.notEqual(textures.prepare(available, plan), key);
  assert.equal(textures.cache.size, 0);
});

test("stored tones are direct RGBA lookups for signed patterns, grey and missing samples", () => {
  const patterns = new Int32Array(65536),
    tones = new Uint8Array(65536);
  patterns.set([0, -1, 1, -2147483648]);
  tones.set([205, 40, 40, 0]);
  const pixels = terrain_pixels_v2({ patterns, tones });
  assert.deepEqual(
    [...pixels.slice(0, 16)],
    [205, 205, 205, 255, 235, 71, 71, 255, 235, 71, 71, 255, 0, 0, 0, 0],
  );
});

test("stored preview, browser build and flight decode agree on a real mirrored sparse window", async () => {
  const mesh = await decode_preview_mesh(compressed, policy, identity);
  await assert.rejects(decode_preview_mesh(compressed), { code: "MESH_STALE" });
  await assert.rejects(
    decode_preview_mesh(compressed, policy, { ...identity, sha256: "wrong" }),
    /mesh changed/,
  );
  await assert.rejects(
    decode_preview_mesh(compressed, policy, {
      ...identity,
      namespace: "wrong",
    }),
    /identity changed/,
  );
  const flight = await decode_flight_mesh(compressed, identity);
  await assert.rejects(
    decode_flight_mesh(compressed, { ...identity, sha256: "wrong" }),
    /changed/,
  );
  await assert.rejects(
    decode_flight_mesh(compressed, { ...identity, short_code: "03" }),
    /identity/,
  );
  assert.deepEqual(flight_topology(flight).indices, mesh.indices);
  const { geometry } = await build_browser_mesh(
    JSON.parse(window_source_json(window)),
    window.metadata,
    { preview: true },
  );
  assert.deepEqual(geometry.positions, mesh.positions);
  assert.deepEqual(geometry.tones, mesh.tones);
  const expected = terrain_pixels_v2(flight);
  for (const data of [geometry, mesh]) {
    let painted;
    const ctx = {
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: (image) => (painted = image.data),
    };
    paint_preview_tile(data, { getContext: () => ctx });
    assert.deepEqual(painted, expected);
  }
});

test("simulator module worker keeps the stored heights despite the legacy escape multiplier and reuses GPU entries", async (t) => {
  const messages = [];
  const old = globalThis.fetch;
  globalThis.self = { postMessage: (message) => messages.push(message) };
  let reads = 0;
  globalThis.fetch = async () => {
    reads++;
    return new Response(compressed);
  };
  t.after(() => {
    delete globalThis.self;
    globalThis.fetch = old;
  });
  await import("../src/pages/assets/SimulatorMesh.worker.js");
  const tile = {
    ...identity,
    bounds: window.metadata.bounds,
    instances: [{ mirror_y: false, bounds: window.metadata.bounds }],
  };
  const plan = {
    namespace: identity.namespace,
    profile: TERRAIN_MESH_PROFILE_V2,
    boundary_policy: policy,
    tiles: [tile],
    level: 2,
    region: { scope: 1 },
  };
  async function run(extra) {
    await self.onmessage({
      data: {
        id: 1,
        plan,
        urls: { "02": "fixture" },
        geometry_keys: [],
        escape_scale: 100,
        ...extra,
      },
    });
    return messages.at(-1).result;
  }
  const first = await run(),
    item = first.items[0];
  const mesh = await decode_preview_mesh(compressed, policy, identity);
  assert.equal(first.escape_scale, 1);
  assert.deepEqual(item.positions, mesh.positions);
  assert.deepEqual(item.pixels, terrain_pixels_v2(mesh));
  assert.deepEqual(item.indices, mesh.indices);
  const next = await run({
    geometry_keys: [item.key],
    current_palette_key: first.palette_key,
  });
  assert.equal(next.cache_hits, 1);
  assert.equal(reads, 1);
  assert.equal(next.items[0].positions, undefined);
  plan.inventory_revision = 2;
  await run();
  plan.inventory_epoch = "new";
  await run();
  assert.equal(reads, 3);
  const window3 = await create_window_reader_v3({
    source_generation: "c7",
    has: () => true,
    read_tile: () => source,
  })("02");
  const bytes = encode_window_mesh(window3).compressed;
  globalThis.fetch = async () => new Response(bytes);
  plan.profile = v3;
  plan.namespace = window3.metadata.namespace;
  Object.assign(tile, {
    namespace: plan.namespace,
    profile: v3,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  });
  const stored = await run({ geometry_keys: [item.key] });
  assert.equal(stored.cache_hits, 0);
  assert.deepEqual(
    stored.items[0].pixels,
    terrain_pixels_v2(await decode_flight_mesh(bytes, tile)),
  );
});

test("v2 transition patches leave equal neighbours unchanged and snap only the finer level", () => {
  const patch = (short_code, h) => ({
    short_code,
    mirror_y: false,
    boundary: {
      heights: new Float32Array(4 * 257).fill(h),
      valid: new Uint8Array(4 * 257).fill(1),
      segments: new Uint8Array(1024).fill(1),
    },
  });
  const [a, b] = weld_terrain_edges([patch("00", 0), patch("01", 1)], true);
  assert.equal(a.changed, false);
  assert.equal(b.changed, false);
  const [coarse, fine] = weld_terrain_edges(
    [patch("00", 0), patch("010", 1)],
    true,
  );
  assert.equal(coarse.changed, false);
  assert.equal(fine.changed, true);
  assert.equal(fine.heights[3 * 257 + 1], 0);
  assert.equal(fine.coordinates[3 * 257 + 1], 0);
  assert.equal(fine.boundary.heights[3 * 257 + 1], 1);
});

const full = () => {
  const mask = new Uint8Array(8257).fill(255);
  mask[8256] = 1;
  return mask;
};
const hole = (mask, i) => (mask[i >> 3] &= ~(1 << (i % 8)));
for (const stride of [1, 2, 4, 8])
  test(
    "flight stride " +
      stride +
      " shares complete indices, reverses winding and respects holes and the drawn diagonal",
    () => {
      const validity = full();
      const direct = flight_topology({ validity }, stride);
      assert.equal(
        direct.indices,
        flight_topology({ validity: full() }, stride).indices,
      );
      assert.equal(direct.indices.length, 6 * (256 / stride) ** 2);
      const reflected = flight_topology({ validity }, stride, true);
      const b = stride,
        c = 257 * stride,
        d = b + c;
      assert.deepEqual([...direct.indices.slice(0, 6)], [0, c, b, b, c, d]);
      assert.deepEqual([...reflected.indices.slice(0, 6)], [0, b, c, b, d, c]);
      const h = new Float32Array(66049);
      h[d] = 1;
      const sample = (top, x, y) =>
        flight_sample(h, top, (x * stride) / 256, (y * stride) / 256);
      assert.equal(sample(direct, 0.5, 0.5), 0);
      assert.equal(sample(reflected, 0.75, 0.75), 0.5);
      hole(validity, stride === 1 ? 0 : 1);
      const sparse = flight_topology({ validity }, stride);
      assert.notEqual(sparse.indices, direct.indices);
      assert.equal(sample(sparse, 0.2, 0.2), null);
      assert.equal(sample(sparse, 0.75, 0.75), 0.5);
      assert.deepEqual([...sparse.indices.slice(0, 3)], [b, c, d]);
      if (stride > 1) {
        const middle = full();
        hole(middle, (stride / 2) * 258);
        const cut = flight_topology({ validity: middle }, stride, true);
        assert.equal(cut.cells[0], 0);
        assert.equal(sample(cut, 0.75, 0.75), null);
      }
    },
  );

test("simulator samples the nonplanar v2 diagonal, mirrored winding and absent triangles", () => {
  const h = new Float32Array(66049);
  h[258] = 1;
  const xyz = new Float32Array(66049 * 3);
  for (let i = 0; i < h.length; i++)
    xyz.set([(i % 257) / 256, h[i], Math.floor(i / 257) / 256], i * 3);
  const surface = new SimulatorTerrainSurface();
  for (const mirror of [false, true]) {
    const validity = full();
    hole(validity, 0);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(xyz, 3));
    geometry.setIndex(
      new THREE.BufferAttribute(
        flight_topology({ validity }, 1, mirror).indices,
        1,
      ),
    );
    const m = new THREE.Mesh(geometry);
    m.scale.set(2, 0.04, mirror ? -2 : 2);
    const height = (x, z) =>
      surface.height_at([m], (x * 2) / 256, (z * m.scale.z) / 256);
    assert.equal(height(0.2, 0.2), null);
    close(height(0.5, 0.5), 0);
    close(height(0.75, 0.75), 0.02);
    geometry.dispose();
  }
});

test("deep placements agree on endpoints and use one reversible height transform for rendering and contact", () => {
  const a = "0".repeat(34),
    b = a.slice(0, -1) + "1";
  const state = {
    position_re: -2 + 2 ** -32,
    position_im: 2 - 2 ** -33,
    altitude_world: 1.1e-10,
  };
  const left = window_layout(a).bounds,
    right = window_layout(b).bounds;
  const x = flight_bounds(left, false, state),
    y = flight_bounds(right, false, state);
  assert.equal(x.z, y.x);
  assert.equal(x.y, y.y);
  assert.equal(x.w, y.w);
  assert.equal(Math.fround(x.z), Math.fround(y.x));
  const make = (short_code, height) => ({
    metadata: {
      short_code,
      namespace: "same",
      profile: TERRAIN_MESH_PROFILE_V2,
      bounds: window_layout(short_code).bounds,
      minimum_height: height,
      maximum_height: height,
    },
    patterns: new Int32Array(65536),
    tones: new Uint8Array(65536),
    validity: full(),
    heights: new Float32Array(66049).fill(height),
  });
  const low = make(a, 0.25),
    high = make(b, 0.75);
  low.patterns.fill(2);
  const placements = [
    { mesh: low },
    { mesh: high },
    { mesh: high, mirror_y: true },
  ];
  assert.throws(
    () =>
      new MeshFlightTerrain({
        placements: [
          {
            mesh: {
              ...low,
              metadata: {
                ...low.metadata,
                profile: { ...TERRAIN_MESH_PROFILE_V2, palette: "wrong" },
              },
            },
          },
        ],
      }),
    /Incompatible/,
  );
  const terrain = new MeshFlightTerrain({ placements, peak: 0.8 });
  terrain.update(state);
  const [one, two, mirror] = terrain.group.children;
  assert.equal(one.geometry.index, two.geometry.index);
  assert.equal(
    two.geometry.attributes.elevation,
    mirror.geometry.attributes.elevation,
  );
  assert.equal(
    two.material.uniforms.colors.value,
    mirror.material.uniforms.colors.value,
  );
  assert.equal(
    one.material.uniforms.relief.value,
    mirror.material.uniforms.relief.value,
  );
  const mid = (bounds) => (bounds.left + bounds.right) / 2;
  close(
    terrain.height_at(mid(left), state.position_im),
    0.8 * (0.5 + 0.5 * 0.75 ** 2),
  );
  close(
    terrain.height_at(mid(right), -state.position_im),
    0.8 * (0.5 - 0.5 * 0.25 ** 2),
  );
  terrain.set_relief("topside", 0.8);
  terrain.update({ ...state, altitude_world: 1e-4 });
  close(
    terrain.height_at(mid(right), -state.position_im),
    0.8 * (0.5 + 0.5 * 0.25 ** 2),
  );
  assert.equal(terrain.height_at(0, 0), null);
  assert.equal(high.heights[258], 0.75);
  assert.throws(
    () =>
      new MeshFlightTerrain({
        placements: [
          { mesh: low, stride: 4 },
          { mesh: high, stride: 2 },
        ],
      }),
    /Incompatible/,
  );
  terrain.dispose();
});

import { TERRAIN_MESH_PROFILE_V3 as v3 } from "@fracto/sdk/terrain/Profile.js";
import { create_window_reader_v3 } from "@fracto/sdk/terrain/Window.js";
test("v3 preview and flight use stored colors, holes and mirrored geometry without preview files", async () => {
  const w = await create_window_reader_v3({
    source_generation: "c7",
    has: () => true,
    read_tile: () => source,
  })("02");
  const { compressed: bytes } = encode_window_mesh(w);
  const id = {
    short_code: "02",
    profile: v3,
    namespace: w.metadata.namespace,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
  const mesh = await decode_flight_mesh(bytes, id),
    preview = await decode_preview_mesh(bytes, policy, id);
  assert.deepEqual(terrain_pixels_v2(mesh), terrain_pixels_v2(preview));
  assert.deepEqual(flight_topology(mesh).indices, preview.indices);
  for (const profile of [
    undefined,
    TERRAIN_MESH_PROFILE_V2,
    { ...v3, palette: "bad" },
  ]) {
    await assert.rejects(decode_flight_mesh(bytes, { ...id, profile }));
    await assert.rejects(
      decode_preview_mesh(bytes, policy, { ...id, profile }),
    );
  }
  const bad = bytes.subarray(0, 20);
  await assert.rejects(
    decode_flight_mesh(bad, {
      ...id,
      sha256: createHash("sha256").update(bad).digest("hex"),
    }),
  );
  assert.throws(
    () =>
      new MeshFlightTerrain({
        placements: [
          { mesh },
          {
            mesh: {
              ...mesh,
              metadata: { ...mesh.metadata, profile: TERRAIN_MESH_PROFILE_V2 },
            },
          },
        ],
      }),
    /Incompatible/,
  );
  const terrain = new MeshFlightTerrain({
    placements: [{ mesh }, { mesh, mirror_y: true }],
    grey: 70,
    pattern: 35,
  });
  try {
    close(terrain.height_at(-1.5, 0.5), terrain.height_at(-1.5, -0.5));
  } finally {
    terrain.dispose();
  }
});
