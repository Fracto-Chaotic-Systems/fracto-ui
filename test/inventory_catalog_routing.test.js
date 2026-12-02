import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";

function load(file, context = {}, shorten = source => source) {
  const module = { exports: {} };
  const source = shorten(readFileSync(new URL(`../src/pages/games/${file}`, import.meta.url), "utf8")).replace(/^import[\s\S]*?;\r?\n/gm, "");
  runInNewContext(transformSync(source, { loader: "js", format: "cjs", define: { "import.meta.env.BASE_URL": '"/"' } }).code, { module, exports: module.exports, ...context });
  return module.exports;
}

test("inventory listing requests the canonical public asset-service URL", async () => {
  const requests = [];
  const hook = load("useInventoryAssets.js", {
    useState: initial => [initial, () => {}], useEffect: effect => effect(), AbortController,
    fetch_inventory_assets: async url => { requests.push(url); return []; },
  }).default;
  hook("material");
  assert.deepEqual(requests, ["/api/asset/environment-catalog?category=material"]);
});

test("preview resources use the public asset route and preserve path encoding", () => {
  const { inventory_file_url } = load("InventoryModelLoader.js", { URL, window: { location: { origin: "https://example.test:3000" } } }, source => source.slice(0, source.indexOf("// Flattened runtime blobs")));
  assert.equal(inventory_file_url({id:"grass"},"runtime/grass model.glb"), "https://example.test:3000/api/asset/environment-catalog/grass/files/runtime/grass%20model.glb");
});

test("component document requests use the public data route with session credentials", async () => {
  const requests = [];
  const { component_request } = load("ComponentDocumentApi.js", { AbortSignal, fetch: async (url, options) => { requests.push({url,options}); return {ok:true,json:async()=>({documents:[]})}; } });
  await component_request();
  assert.equal(requests[0].url,"/api/data/component-documents");
  assert.equal(requests[0].options.credentials,"include");
});
