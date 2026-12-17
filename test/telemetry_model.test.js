import test from "node:test";
import assert from "node:assert/strict";
import {
  entity_graph,
  merge_latest,
  merge_events,
  metrics_for,
  freshness,
} from "../src/pages/admin/TelemetryModel.js";
import { create_telemetry_backend } from "../src/backend/TelemetryBackend.js";

test("late summary replay cannot rewind current gauges; expiry is unknown rather than zero", () => {
  const sample = {
    id: "new",
    type: "activity_summary",
    nodeId: "local/tiles",
    stageId: "tile.fetch",
    timestamp: 10000,
    inFlight: 2,
    count: 3,
  };
  const latest = merge_latest(
    [sample],
    [{ ...sample, id: "old", timestamp: 9000, count: 100 }],
  );
  assert.equal(latest[0].id, "new");
  assert.equal(metrics_for({ stages: ["tile.fetch"] }, latest, 11000).count, 3);
  const stale = metrics_for({}, latest, 20000);
  assert.equal(stale.count, null);
  assert.equal(stale.active, false);
  assert.equal(freshness(sample, 26000), "unavailable");
  assert.equal(merge_latest(latest, latest).length, 1);
});
test("correlated records retain capture time, span order and identities across replay and late delivery", () => {
  const a = { id: "a", timestamp: 10, spanId: "one", spanSequence: 1 },
    b = { id: "b", timestamp: 10, spanId: "one", spanSequence: 2 };
  const rows = merge_events([b], [a, b]);
  assert.deepEqual(rows, [a, b]);
  assert.deepEqual(
    merge_events(rows, [{ id: "c", timestamp: 11 }], 2).map((e) => e.id),
    ["b", "c"],
  );
});
test("logical topology has bounded rectangles and dashed, directed flows without exposing private endpoint origins", () => {
  const topology = {
    deploymentId: "local",
    nodes: [
      "root",
      "data-server",
      "asset-server",
      "tiles-server",
      "admin-server",
      "ui",
      "ai-server",
    ].map((s) => ({ id: "local/fracto-" + s, serviceId: "fracto-" + s })),
    edges: [],
    externalEndpoints: Array.from({ length: 20 }, (_, i) => ({
      id: "external/peer-" + i,
      name: "Peer " + i,
      kind: "mesh_peer",
    })),
  };
  const graph = entity_graph(topology, 12);
  assert.equal(graph.overflow, 8);
  assert.ok(graph.nodes.length < 100);
  assert.ok(graph.nodes.some((n) => n.data.kind === "logical volume"));
  assert.ok(graph.nodes.some((n) => n.data.kind === "data structure"));
  for (const edge of graph.edges) {
    assert.equal(edge.style.strokeDasharray, "7 5");
    assert.ok(graph.nodes.some((n) => n.id === edge.source));
    assert.ok(graph.nodes.some((n) => n.id === edge.target));
  }
});
test("browser transport preserves production service prefix and sends only existing session credentials", async () => {
  let requested, options, socketUrl;
  const backend = create_telemetry_backend("https://example.test/api/main", {
    fetcher: async (url, init) => {
      requested = url;
      options = init;
      return { ok: true, json: async () => ({}) };
    },
    Socket: class {
      constructor(url) {
        socketUrl = url;
        this.readyState = 1;
      }
      close() {}
      addEventListener(type, fn) {
        if (type === "open") queueMicrotask(fn);
      }
    },
  });
  backend.socket("a".repeat(32));
  await backend.get("snapshot");
  assert.equal(
    requested,
    "https://example.test/api/main/api/telemetry/v1/snapshot",
  );
  assert.equal(options.credentials, "include");
  const url = new URL(socketUrl);
  assert.equal(url.origin, "wss://example.test");
  assert.equal(url.pathname, "/api/main/ws/telemetry");
  assert.equal(url.searchParams.get("traceId"), "a".repeat(32));
  assert.equal(
    url.searchParams.get("viewerId"),
    options.headers["X-Fracto-Telemetry-Viewer"],
  );
  assert.match(options.headers["X-Fracto-Telemetry-Viewer"], /^[a-f0-9-]{36}$/);
  backend.setVisible(false);
});

test("a new emitter instance clears old current-state gauges without treating filtered sequences as gaps", () => {
  const previous = [
    {
      id: "h1",
      type: "health",
      nodeId: "node",
      timestamp: 100,
      instanceId: "old",
    },
    {
      id: "s1",
      type: "activity_summary",
      nodeId: "node",
      stageId: "mesh.build",
      timestamp: 100,
      instanceId: "old",
      inFlight: 9,
    },
  ];
  const rows = merge_latest(previous, [
    {
      id: "h2",
      type: "health",
      nodeId: "node",
      timestamp: 101,
      instanceId: "new",
    },
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].instanceId, "new");
});

test("viewer identity supports HTTP LAN administration without randomUUID", () => {
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis.crypto,
    "randomUUID",
  );
  let url;
  try {
    Object.defineProperty(globalThis.crypto, "randomUUID", {
      configurable: true,
      value: undefined,
    });
    const backend = create_telemetry_backend("http://10.0.0.182:3001", {
      Socket: class {
        constructor(value) {
          url = new URL(value);
        }
        close() {}
        addEventListener() {}
      },
    });
    backend.socket();
    assert.match(
      url.searchParams.get("viewerId"),
      /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,
    );
    backend.setVisible(false);
  } finally {
    if (descriptor)
      Object.defineProperty(globalThis.crypto, "randomUUID", descriptor);
    else delete globalThis.crypto.randomUUID;
  }
});

test("disconnected status probes omit the viewer header so disabled endpoints remain readable", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let options;
  try {
    const backend = create_telemetry_backend("http://localhost:3101", {
      fetcher: async (_url, init) => {
        options = init;
        return { ok: false, status: 404 };
      },
    });
    const pending = backend.get("snapshot");
    t.mock.timers.tick(5000);
    await assert.rejects(pending, { status: 404 });
    assert.equal(options.credentials, "include");
    assert.equal(options.headers, undefined);
    backend.setVisible(false);
  } finally {
    t.mock.timers.reset();
  }
});

test("an unhandled upgrade cannot leave a telemetry connection pending forever", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let closed = 0,
    notified = 0;
  try {
    const backend = create_telemetry_backend("http://localhost:3101", {
      Socket: class {
        readyState = 0;
        addEventListener() {}
        close() {
          closed++;
        }
      },
    });
    const socket = backend.socket();
    socket.onclose = () => notified++;
    t.mock.timers.tick(5000);
    assert.equal(closed, 1);
    assert.equal(notified, 1);
    assert.equal(socket.onclose, null);
    backend.setVisible(false);
  } finally {
    t.mock.timers.reset();
  }
});

test("failed upgrade cleanup notifies before the handshake deadline", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let notified = 0;
  try {
    const backend = create_telemetry_backend("http://localhost:3101", {
      Socket: class {
        readyState = 0;
        addEventListener() {}
        close() {
          this.readyState = 2;
        }
      },
    });
    const socket = backend.socket();
    socket.onclose = () => notified++;
    socket.close();
    t.mock.timers.tick(250);
    assert.equal(notified, 1);
    t.mock.timers.tick(5000);
    assert.equal(notified, 1);
    backend.setVisible(false);
  } finally {
    t.mock.timers.reset();
  }
});

test("canceled waiting reads do not impersonate server viewer-limit errors", async () => {
  let fetched = 0;
  const backend = create_telemetry_backend("http://localhost:3101", {
    fetcher: async () => {
      fetched++;
    },
  });
  const abort = new AbortController();
  const pending = backend.get("snapshot", abort.signal);
  abort.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(fetched, 0);
  backend.setVisible(false);
});
