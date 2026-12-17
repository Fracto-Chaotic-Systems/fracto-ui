import test from "node:test";
import assert from "node:assert/strict";
import { watch_overview } from "../src/pages/admin/TelemetryLive.js";

test("chunk bootstrap publishes atomically, deduplicates updates and releases subscriptions when hidden", async () => {
  let socket,
    aborted = false;
  const updates = [],
    states = [];
  const client = {
    socket() {
      socket = {
        close() {
          socket.onclose?.();
        },
      };
      return socket;
    },
    get: async (_, signal) => {
      signal.addEventListener("abort", () => {
        aborted = true;
      });
      return { latest: [] };
    },
  };
  const stop = watch_overview(client, {
    update: (s) => updates.push(s),
    status: (s) => states.push(s),
    gap() {},
  });
  const send = (value) => socket.onmessage({ data: JSON.stringify(value) });
  const e = { id: "one", nodeId: "local", type: "health", timestamp: 10 };
  send({ type: "topology", topology: { deploymentId: "local" } });
  send({
    type: "snapshot",
    part: 0,
    final: false,
    epoch: "a",
    cursor: 3,
    latest: [e],
  });
  await new Promise((r) => setTimeout(r, 270));
  assert.equal(updates.length, 0);
  send({
    type: "snapshot",
    part: 1,
    final: true,
    epoch: "a",
    cursor: 3,
    latest: [e],
  });
  send({ type: "events", events: [{ ...e, id: "old", timestamp: 9 }] });
  await new Promise((r) => setTimeout(r, 270));
  assert.equal(updates.length, 1);
  assert.equal(updates[0].snapshot.latest[0].id, "one");
  assert.ok(states.includes("Live"));
  stop();
  const count = updates.length;
  await new Promise((r) => setTimeout(r, 270));
  assert.equal(updates.length, count);
});
test("HTTP authorization failure after upgrade denial stops reconnect attempts", async () => {
  let socket,
    connections = 0;
  const states = [];
  const stop = watch_overview(
    {
      socket() {
        connections++;
        return (socket = { close() {} });
      },
      get: async () => {
        throw Object.assign(Error(), { status: 403 });
      },
    },
    { update() {}, status: (x) => states.push(x), gap() {} },
  );
  socket.onclose();
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(states.includes("Access denied"));
  assert.equal(connections, 1);
  stop();
});

test("duplicate close notifications cannot abort the status probe or multiply retries", async () => {
  let socket,
    calls = 0;
  const states = [];
  const stop = watch_overview(
    {
      socket() {
        return (socket = { close() {} });
      },
      async get(_route, signal) {
        calls++;
        await new Promise((resolve, reject) => {
          setTimeout(resolve, 10);
          signal.addEventListener(
            "abort",
            () => reject(Object.assign(Error("aborted"), { status: 429 })),
            { once: true },
          );
        });
        throw Object.assign(Error("disabled"), { status: 404 });
      },
    },
    { update() {}, status: (s) => states.push(s), gap() {} },
  );
  try {
    socket.onclose();
    socket.onclose();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(calls, 1);
    assert.equal(states.at(-1), "Telemetry disabled or endpoint unavailable");
  } finally {
    stop();
  }
});
