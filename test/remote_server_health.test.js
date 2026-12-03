import assert from "node:assert/strict";
import { test } from "node:test";
import { create_remote_health_reader } from "../src/backend/RemoteServerHealth.js";
const health = { contract_version: 1, services: { main: "healthy" } };

test("direct main-server health retains credential-free requests", async () => {
  const calls = [];
  const read = create_remote_health_reader(async (url, options) => {
    calls.push(url);
    assert.equal(options.credentials, "omit");
    assert.ok(options.signal instanceof AbortSignal);
    return health;
  });
  assert.equal(await read("http://10.0.0.182:3001/"), health);
  assert.deepEqual(calls, ["http://10.0.0.182:3001/healthz"]);
});

for (const base of [
  "http://10.0.0.98:3000",
  "https://fracto.mikehallstudio.com:3000",
]) {
  test(`proxied health uses the API route without probing UI HTML at ${base}`, async () => {
    const calls = [];
    const read = create_remote_health_reader(async (url) => {
      calls.push(url);
      if (url.endsWith("/api/main/healthz")) return health;
      throw new Error("UI HTML must not be requested");
    });
    assert.equal(await read(base + "/"), health);
    assert.equal(await read(base + "/"), health);
    assert.deepEqual(calls, [
      base + "/api/main/healthz",
      base + "/api/main/healthz",
    ]);
  });
}

for (const [ui, main] of [
  [3006, 3001],
  [3106, 3101],
])
  test(`direct UI port ${ui} probes main port ${main}, never Vite or static HTML`, async () => {
    const calls = [];
    const read = create_remote_health_reader(async (url, options) => {
      calls.push(url);
      assert.equal(options.credentials, "omit");
      return health;
    });
    assert.equal(await read(`http://dev.example:${ui}/`), health);
    assert.deepEqual(calls, [`http://dev.example:${main}/healthz`]);
  });

test("custom direct-main ports retain fallback discovery without enabling no-cors", async () => {
  const calls = [];
  const read = create_remote_health_reader(async (url, options) => {
    calls.push(url);
    assert.equal(options.mode, undefined);
    if (url.includes("/api/main/")) throw new TypeError("Failed to fetch");
    return health;
  });
  assert.equal(await read("http://custom.example:4201"), health);
  assert.equal(await read("http://custom.example:4201"), health);
  assert.deepEqual(calls, [
    "http://custom.example:4201/api/main/healthz",
    "http://custom.example:4201/healthz",
    "http://custom.example:4201/healthz",
  ]);
});

test("a changed deployment is rediscovered and health contracts remain validated", async () => {
  let proxied = true;
  const read = create_remote_health_reader(async (url) => {
    if (url.includes("/api/main/") === proxied) return health;
    throw new Error("not found");
  });
  assert.equal(await read("http://server"), health);
  proxied = false;
  assert.equal(await read("http://server"), health);
  const invalid = create_remote_health_reader(async () => ({
    contract_version: 2,
    services: {},
  }));
  await assert.rejects(
    invalid("http://server"),
    /Unsupported server health contract/,
  );
});
