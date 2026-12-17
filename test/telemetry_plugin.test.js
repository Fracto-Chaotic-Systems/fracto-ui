import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { telemetry_plugin } from "../scripts/telemetry_plugin.js";

test("Vite replacement prepares without borrowing the old runtime and awaits one durable close", async () => {
  let current,
    started = 0,
    closed = 0;
  const runtimes = [];
  const start = () => {
    if (current) return current;
    started++;
    const runtime = {
      close: async () => {
        closed++;
        current = null;
        await Promise.resolve();
      },
    };
    runtimes.push(runtime);
    return (current = runtime);
  };
  const fixture = () => {
    const httpServer = new EventEmitter();
    let handle;
    return {
      httpServer,
      middlewares: {
        use(fn) {
          handle = fn;
        },
      },
      request() {
        handle({}, {}, () => {});
      },
    };
  };
  const middleware = () => assert.ok(current);
  const first = telemetry_plugin({ start, middleware }),
    a = fixture();
  first.configureServer(a);
  assert.equal(started, 0);
  a.httpServer.emit("listening");
  a.request();
  assert.equal(started, 1);
  const second = telemetry_plugin({ start, middleware }),
    b = fixture();
  second.configureServer(b);
  assert.equal(started, 1);
  const draining = first.closeBundle();
  assert.equal(closed, 0);
  a.request(); // Last in-flight requests still observe the old emitter.
  a.httpServer.emit("close");
  await draining;
  await first.closeBundle();
  assert.equal(closed, 1);
  b.httpServer.emit("listening");
  b.request();
  assert.equal(started, 2);
  assert.notEqual(runtimes[0], current);
  b.httpServer.emit("close");
  await second.closeBundle();
  assert.equal(closed, 2);
});

test("middleware-mode and disabled telemetry initialize once and delegate without repeated runtime construction", async () => {
  let started = 0,
    delegated = 0,
    handle;
  const plugin = telemetry_plugin({
    start() {
      started++;
      return { enabled: false, async close() {} };
    },
    middleware(_req, _res, next) {
      delegated++;
      next();
    },
  });
  plugin.configureServer({
    middlewares: {
      use(fn) {
        handle = fn;
      },
    },
  });
  handle({}, {}, () => {});
  handle({}, {}, () => {});
  assert.equal(started, 1);
  assert.equal(delegated, 2);
  await plugin.closeBundle();
});
