import test from "node:test";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const output = buildSync({
  entryPoints: [
    new URL(
      "../src/pages/admin/TelemetryTrace.jsx",
      import.meta.url,
    ).pathname.replace(/^\/([A-Z]:)/, "$1"),
  ],
  bundle: true,
  platform: "node",
  format: "cjs",
  jsx: "automatic",
  external: ["react", "react/jsx-runtime"],
  write: false,
});
const module = { exports: {} };
runInNewContext(output.outputFiles[0].text, {
  module,
  exports: module.exports,
  require: createRequire(import.meta.url),
});
const { EventTable } = module.exports;

test("event table marks only an explicitly selected error and escapes server-controlled labels", () => {
  const ordinary = {
    id: "a",
    timestamp: 1000,
    stageId: "<script>alert(1)</script>",
    spanId: "span",
    spanSequence: 1,
    phase: "started",
  };
  const row = renderToStaticMarkup(
    React.createElement(EventTable, { events: [ordinary] }),
  );
  assert.ok(!row.includes("selected failure"));
  assert.ok(!row.includes("<script>"));
  assert.ok(row.includes("&lt;script&gt;"));
  const error = {
    ...ordinary,
    id: "b",
    type: "error",
    errorId: "error",
    phase: "failed",
  };
  const selected = renderToStaticMarkup(
    React.createElement(EventTable, {
      events: [ordinary, error],
      selectedError: "error",
    }),
  );
  assert.equal(selected.match(/selected failure/g)?.length, 1);
  assert.ok(selected.includes("Sanitized error context"));
  assert.ok(selected.includes("Captured record"));
});

test("live trace batches survive deferred React updates after the transport buffer is cleared", () => {
  const states = [],
    updates = [],
    effects = [],
    timers = [];
  const realRequire = createRequire(import.meta.url);
  const hooks = {
    ...React,
    useState(initial) {
      const slot = states.length;
      states.push(initial);
      return [initial, (update) => updates.push({ slot, update })];
    },
    useEffect(effect) {
      effects.push(effect);
    },
    useRef() {
      return { current: null };
    },
  };
  const isolated = { exports: {} };
  runInNewContext(output.outputFiles[0].text, {
    module: isolated,
    exports: isolated.exports,
    require: (name) => (name === "react" ? hooks : realRequire(name)),
    AbortController,
    setTimeout: (callback) => {
      timers.push(callback);
      return timers.length;
    },
    clearTimeout() {},
  });
  const socket = { close() {} },
    id = "a".repeat(32);
  isolated.exports.default({
    traceId: id,
    client: { get: () => new Promise(() => {}), socket: () => socket },
    openTrace() {},
    reportError(error) {
      throw error;
    },
  });
  const cleanup = effects.map((effect) => effect()).filter(Boolean);
  const event = {
    id: "captured",
    traceId: id,
    spanId: "span",
    spanSequence: 1,
    timestamp: 123456,
  };
  socket.onmessage({
    data: JSON.stringify({ type: "events", events: [event] }),
  });
  timers.shift()(); // React may defer invoking the updater until after this returns.
  const update = updates.find((entry) => entry.slot === 0);
  const result = update.update(states[0]);
  assert.equal(result.events.length, 1);
  assert.equal(result.events[0].id, event.id);
  assert.equal(result.events[0].timestamp, event.timestamp);
  cleanup.forEach((close) => close());
});
