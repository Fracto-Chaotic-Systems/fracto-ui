import test from "node:test";
import assert from "node:assert/strict";
import { setImmediate as tick } from "node:timers/promises";
import MeshGenerator from "../src/pages/tiles/MeshGenerator.js";
const task = {
  token: "attempt",
  profile: { version: 1 },
  source_sha256: "source",
  metadata: { short_code: "01", bounds: { left: 0, right: 1 } },
  scope: 3,
};
function setup(overrides = {}) {
  const calls = [],
    states = [];
  const worker = {
    terminate() {
      this.closed = true;
    },
    postMessage(m) {
      this.message = m;
    },
  };
  const g = new MeshGenerator({
    worker: () => worker,
    notify: (v) => states.push(v),
    profile: (v) => v.version === 1,
    request: async (path, method, signal, body) => {
      calls.push({ path, method, signal, body });
      if (overrides[path]) return overrides[path]();
      if (path === "claim") return task;
      if (method === "GET") return [[1]];
      return { sha256: "receipt", bytes: 4, source_sha256: "source" };
    },
  });
  const send = (sha = "source", geometry, bytes = 4) =>
    worker.onmessage({
      data: {
        id: "attempt",
        source_sha256: sha,
        geometry,
        compressed: new ArrayBuffer(bytes),
      },
    });
  return { calls, states, g, worker, send };
}
test("explicit participation, drain after tile, resume and stop", async () => {
  const { g, worker, states, calls, send } = setup();
  assert.equal(calls.length, 0);
  g.start();
  g.start();
  await tick();
  assert.equal(worker.message.id, task.token);
  assert.equal(worker.message.preview, true);
  assert.equal(states.at(-1).frame.tile, worker.message.tile);
  g.pause();
  const geometry = { metadata: task.metadata };
  send("source", geometry);
  await tick();
  const uploading = states.find((s) => s.stage === "uploading");
  assert.equal(uploading.frame.geometry, geometry);
  assert.equal(uploading.frame.tile, worker.message.tile);
  assert.equal(uploading.completed, 0);
  assert.equal(states.at(-1).stage, "paused");
  assert.equal(states.at(-1).preview, "01");
  assert.equal(states.at(-1).scope, 3);
  assert.equal(states.at(-1).completed, 1);
  assert.equal(states.at(-1).bytes, 4);
  assert.deepEqual(
    calls.map((c) => c.method),
    ["POST", "GET", "PUT"],
  );
  g.start();
  await tick();
  g.stop();
  await tick();
  assert.equal(calls.at(-1).path, "attempt/release");
  assert.ok(worker.closed);
});
test("average counts confirmed uploads across pauses and resets on a fresh start", async () => {
  let bytes = 2048;
  const { g, states, send } = setup({
    "attempt/result": () => ({
      sha256: "receipt",
      bytes,
      source_sha256: "source",
    }),
  });
  for (bytes of [2048, 4096]) {
    g.start();
    await tick();
    g.pause();
    send("source", undefined, bytes);
    await tick();
  }
  assert.equal(states.at(-1).averageBytes, 3072);
  g.start();
  g.stop();
  g.start();
  assert.equal(states.at(-1).averageBytes, null);
  assert.equal(states.at(-1).bytes, 0);
  g.stop();
});
test("a late claim is returned after stop", async () => {
  let resolve;
  const { g, calls } = setup({
    claim: () => new Promise((r) => (resolve = r)),
  });
  g.start();
  g.stop();
  resolve(task);
  await tick();
  assert.ok(calls[0].signal.aborted);
  assert.equal(calls.at(-1).path, "attempt/release");
});
test("wrong digest is never uploaded", async () => {
  const { g, calls, send, states } = setup();
  g.start();
  await tick();
  send("wrong");
  await tick();
  g.stop();
  assert.ok(!calls.some((c) => c.method === "PUT"));
  assert.equal(states.at(-1).failed, 1);
});
test("receipt retry reuses the exact binary payload", async () => {
  let n = 0;
  const { g, calls, send, states } = setup({
    "attempt/result": () => {
      if (!n++) throw Error("lost");
      return { sha256: "receipt", bytes: 4, source_sha256: "source" };
    },
  });
  g.start();
  await tick();
  send();
  await tick();
  g.stop();
  assert.equal(n, 2);
  assert.equal(states.at(-1).averageBytes, 4);
  assert.equal(calls[2].body, calls[3].body);
  assert.equal(states.at(-1).completed, 1);
});
test("idle and authorization responses are distinct", async () => {
  for (const [stage, result] of [
    ["waiting", {}],
    ["busy", 429],
    ["forbidden", 403],
    ["incompatible", { ...task, profile: { version: 2 } }],
  ]) {
    const { g, states } = setup({
      claim: () => {
        if (typeof result === "number")
          throw Object.assign(Error(), { status: result });
        return result;
      },
    });
    g.start();
    await tick();
    const latest = states.at(-1);
    g.stop();
    assert.equal(latest.stage, stage);
  }
});

test("automation explicitly enables discovery and does not leak into operator claims", async () => {
  const { g, calls } = setup({ automate: () => ({}), claim: () => ({}) });
  g.start(true);
  await tick();
  g.pause();
  g.start();
  await tick();
  g.stop();
  assert.deepEqual(
    calls.map((c) => c.path),
    ["automate", "claim"],
  );
});

test("pausing a queued claim cancels promptly without waiting for a tile", async () => {
  let cancel;
  const { g, states } = setup({
    claim: () =>
      new Promise((resolve, reject) => {
        cancel = reject;
      }),
  });
  g.start();
  await tick();
  const controller = g.run.controller;
  g.pause();
  assert.equal(controller.signal.aborted, true);
  assert.equal(states.at(-1).stage, "paused");
  assert.equal(g.run, null);
  cancel(Object.assign(Error("cancelled"), { name: "AbortError" }));
  await tick();
  assert.equal(states.at(-1).stage, "paused");
});

test("a logged source failure stops only its client until manual resume", async () => {
  const source_failure = {code:"000",source_code:"001",diagnostic:"source_malformed"};
  let n = 0;
  const {g,calls,states} = setup({automate:()=>++n===1 ? {source_failure} : {}});
  const other = setup({automate:()=>({})});
  try {
    other.g.start(true,3);
    g.start(true,3);
    await tick();
    assert.equal(states.at(-1).stage,"sourceStopped");
    assert.equal(states.at(-1).active,false);
    assert.deepEqual(states.at(-1).sourceFailure,source_failure);
    assert.equal(g.run,null);
    assert.equal(calls.length,1);
    assert.equal(other.states.at(-1).active,true);
    g.start(true,3);
    await tick();
    assert.equal(states.at(-1).sourceFailure,undefined);
    assert.equal(states.at(-1).stage,"waiting");
    assert.equal(calls.length,2);
  } finally {
    g.stop();
    other.g.stop();
  }
});

import { TERRAIN_MESH_PROFILE_V3 as v3 } from "@fracto/sdk/terrain/Profile.js";
test("pipeline browser overlaps one PUT, requests deltas and drains both receipts on pause", async () => {
  const { g, worker, states } = setup();
  const requests = [],
    reports = [],
    receipts = [];
  let clock = 100;
  g.now = () => clock;
  let count = 0;
  const sha = "a".repeat(64);
  const identity = {
    source_sha256: sha,
    namespace: "n",
    source_generation: "test",
  };
  g.profile = () => true;
  g.request = async (path, method, signal, body, version, timings) => {
    requests.push(path);
    if (method === "GET") {
      clock += 9;
      return { tiles: {} };
    }
    if (method === "PUT") reports.push(timings);
    if (method === "PUT")
      return new Promise((resolve) =>
        receipts.push(() =>
          resolve({
            sha256: sha,
            source_sha256: sha,
            submitted_bytes: 4,
            submitted_sha256: sha,
            bytes: 4,
            window_sha256: sha,
          }),
        ),
      );
    const token = String(++count);
    return {
      token,
      pipeline: true,
      work_version: 3,
      profile: v3,
      scope: 2,
      source_sha256: sha,
      window_sha256: sha,
      metadata: {
        ...identity,
        profile: v3,
        short_code: "00" + token,
        window_sha256: sha,
        slots: [],
      },
    };
  };
  const send = (id) =>
    worker.onmessage({
      data: {
        id,
        work_version: 3,
        source_sha256: sha,
        window_sha256: sha,
        submitted_sha256: sha,
        compressed: new ArrayBuffer(4),
        buildMs: id === "1" ? 17 : undefined,
        cached: [["002", identity]],
      },
    });
  try {
    g.start(true, 3);
    await tick();
    assert.ok(worker.message.pipeline);
    clock += 31;
    send("1");
    for (let i = 0; i < 50 && worker.message.id !== "2"; i++)
      await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(requests, [
      "automate",
      "1/source",
      "1/result",
      "automate",
      "2/source?omit=002",
    ]);
    assert.equal(states.at(-1).completed, 0);
    g.pause();
    clock += 11;
    send("2");
    await tick();
    assert.equal(receipts.length, 1);
    clock += 80;
    receipts[0]();
    await tick();
    assert.equal(receipts.length, 2);
    assert.deepEqual(reports, [[9, 17, 0], [9, 11, 80, 100]]);
    assert.equal(states.at(-1).completed, 1);
    assert.ok(g.run);
    receipts[1]();
    await tick();
    assert.equal(states.at(-1).completed, 2);
    assert.equal(states.at(-1).stage, "paused");
    assert.equal(count, 2);
    assert.ok(!requests.some((p) => p.endsWith("release")));
  } finally {
    g.stop();
  }
});

test("worker retains numerical samples across preview buffer transfers", async (t) => {
  const { create_window_reader_v3 } = await import("@fracto/sdk/terrain/Window.js");
  const { window_source_json, cached_sources } = await import("@fracto/sdk/terrain/WindowWork.js");
  const { build_browser_mesh } = await import("@fracto/sdk/terrain/BrowserMesh.js");
  const previous = Object.getOwnPropertyDescriptor(globalThis, "self");
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "self", previous);
    else delete globalThis.self;
  });
  let result;
  globalThis.self = {
    postMessage(value, transfer) {
      result = structuredClone(value, { transfer });
    },
  };
  await import("../src/pages/tiles/MeshBrowser.worker.js");
  const read = create_window_reader_v3({
    source_generation: "test",
    has: () => true,
    retain_json: true,
    read_tile: (code) => Array.from({ length: 256 }, () =>
      Array(256).fill([parseInt(code, 4) % 3, parseInt(code, 4)])),
  });
  for (const [id, count] of [["00330", 25], ["00331", 5], ["00330", 0]]) {
    const window = await read(id);
    const { metadata } = window;
    const omit = cached_sources(metadata, new Map(result?.cached));
    const tile = JSON.parse(window_source_json(window, omit));
    assert.equal(Object.keys(tile.tiles).length, count);
    await globalThis.self.onmessage({
      data: { id, tile, metadata, pipeline: true, preview: true },
    });
    assert.ok(!result.error, result.error);
    assert.ok(Number.isFinite(result.buildMs) && result.buildMs >= 0);
    const full = await build_browser_mesh(JSON.parse(window_source_json(window)), metadata);
    assert.deepEqual(result.compressed, full.compressed);
    assert.equal(result.geometry.tones.length, 65536);
  }
});
