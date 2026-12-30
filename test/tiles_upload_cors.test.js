import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { createHash, webcrypto } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { sha256 } from "@noble/hashes/sha2.js";
import { build_browser_mesh } from "@fracto/sdk/terrain/BrowserMesh.js";
import { create_window_reader_v3 } from "@fracto/sdk/terrain/Window.js";
import { window_source_json } from "@fracto/sdk/terrain/WindowWork.js";
import { mesh_browser_supported } from "../src/pages/tiles/MeshBrowserSupport.js";

function backend_source() {
  return readFileSync(
    new URL("../src/backend/TilesBackend.jsx", import.meta.url),
    "utf8",
  )
    .replace(/^import[\s\S]*?;\r?\n/gm, "")
    .replace("import.meta.env.VITE_FRACTO_PROD_URL", '"https://tiles.example"')
    .replace("export class TilesBackend", "class TilesBackend")
    .replace("export default TilesBackend;", "");
}

test("tile uploads leave CORS response policy to the remote server", () => {
  const calls = [];
  const source = backend_source();
  const Backend = runInNewContext(source + ";TilesBackend", {
    axios: {
      post: (...args) => {
        calls.push(args);
        return Promise.resolve();
      },
    },
    console,
  });
  const points = { points: [1, 2, 3] };
  Backend.upload_points("12", points, "indexed");
  assert.equal(calls.length, 1);
  assert.equal(
    calls[0][0],
    "https://tiles.example/new_tile.php?short_code=12&dir=indexed",
  );
  assert.equal(calls[0][1], points);
  assert.equal(calls[0].length, 2);
});

function mesh_backend(crypto) {
  const calls = [];
  const Backend = runInNewContext(backend_source() + ";TilesBackend", {
    crypto,
    service_origin: () => "http://lab/tiles",
    request_json: async (url, options) => {
      calls.push({ url, options });
      return {};
    },
  });
  return { Backend, calls };
}

test("HTTP lab mesh requests carry one valid worker identity per document without randomUUID", async () => {
  const crypto = {
    getRandomValues: (bytes) => webcrypto.getRandomValues(bytes),
  };
  const { Backend, calls } = mesh_backend(crypto);
  await Backend.mesh_production();
  await Backend.mesh_work("automate", "POST");
  await Backend.mesh_work("lease/renew", "POST");
  await Backend.mesh_work(
    "lease/result",
    "PUT",
    undefined,
    new Uint8Array([1]),
  );
  const payload = new Uint8Array([3, 2, 1]);
  await Backend.mesh_work("lease/result", "PUT", undefined, payload, 3, [12, 4, 0, 41]);
  const upload = calls.at(-1);
  assert.equal(new URL(upload.url).searchParams.get("timings"), "12,4,0,41");
  assert.equal(upload.options.body, payload);
  await Backend.mesh_work("lease/release", "POST");
  await Backend.mesh_failure_action({ action: "retry" });
  await Backend.mesh_targets({ level: 12 });
  assert.ok(calls.find((call) => call.url.endsWith("/automate?wait_ms=20000")));
  const id = calls[0].options.headers["X-Fracto-Mesh-Client"];
  assert.match(
    id,
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,
  );
  assert.ok(
    calls.every((call) => call.options.headers["X-Fracto-Mesh-Client"] === id),
  );
  const other = mesh_backend(crypto);
  await other.Backend.mesh_production();
  assert.notEqual(other.calls[0].options.headers["X-Fracto-Mesh-Client"], id);
});

test("secure browser mesh requests retain the native randomUUID identity", async () => {
  const id = "12345678-1234-4234-8234-123456789abc";
  const { Backend, calls } = mesh_backend({ randomUUID: () => id });
  await Backend.mesh_production();
  await Backend.mesh_work("claim", "POST");
  assert.ok(
    calls.every((call) => call.options.headers["X-Fracto-Mesh-Client"] === id),
  );
});

test("HTTP mesh worker builds the same verified mesh without secure-context crypto", async () => {
  const messages = [];
  const self = {
    postMessage: (result, transfer) => messages.push({ result, transfer }),
  };
  const source = readFileSync(
    new URL("../src/pages/tiles/MeshBrowser.worker.js", import.meta.url),
    "utf8",
  ).replace(/^import .*;\r?\n/gm, "");
  runInNewContext(source, { self, build_browser_mesh, sha256 });
  const tile = Array.from({ length: 256 }, () => Array(256).fill([1, 2]));
  const window = await create_window_reader_v3({
    source_generation: "http-worker-test",
    has: (code) => code === "010",
    read_tile: () => tile,
    retain_json: true,
  })("010");
  const { metadata } = window;
  const work = JSON.parse(window_source_json(window));
  await self.onmessage({
    data: { id: "lease", tile: work, metadata, preview: true },
  });
  assert.equal(messages.length, 1);
  const { result, transfer } = messages[0];
  assert.equal(result.error, undefined);
  assert.equal(result.id, "lease");
  assert.equal(
    result.source_sha256,
    createHash("sha256").update(JSON.stringify(tile)).digest("hex"),
  );
  assert.equal(result.work_version, 3);
  assert.equal(result.window_sha256, metadata.window_sha256);
  const native = await build_browser_mesh(work, metadata);
  assert.deepEqual(
    gunzipSync(result.compressed),
    gunzipSync(native.compressed),
  );
  assert.equal(transfer.length, 6);
  assert.equal(transfer[0], result.compressed);
  assert.equal(transfer[4], result.geometry.tones.buffer);
  assert.equal(transfer[5], result.geometry.patterns.buffer);
});

test("HTTP mesh browser support depends on worker capabilities, not HTTPS or subtle crypto", () => {
  const platform = {
    isSecureContext: false,
    crypto: {},
    Worker: () => {},
    CompressionStream: () => {},
    AbortSignal: { timeout: () => {} },
  };
  assert.equal(mesh_browser_supported(platform), true);
  for (const missing of ["Worker", "CompressionStream", "AbortSignal"]) {
    assert.equal(
      mesh_browser_supported({ ...platform, [missing]: undefined }),
      false,
    );
  }
});
