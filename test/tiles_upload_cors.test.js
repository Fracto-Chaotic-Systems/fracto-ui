import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

test("tile uploads leave CORS response policy to the remote server", () => {
  const calls = [];
  const source = readFileSync(
    new URL("../src/backend/TilesBackend.jsx", import.meta.url),
    "utf8",
  )
    .replace(/^import[\s\S]*?;\r?\n/gm, "")
    .replace("import.meta.env.VITE_FRACTO_PROD_URL", '"https://tiles.example"')
    .replace("export class TilesBackend", "class TilesBackend")
    .replace("export default TilesBackend;", "");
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
