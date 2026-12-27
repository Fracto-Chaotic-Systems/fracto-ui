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
