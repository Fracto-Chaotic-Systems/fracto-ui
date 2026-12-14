import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

test("General tab requires a reviewed nonempty scan and confirms the same server", async () => {
  const read = (name) =>
    readFileSync(new URL("../src/" + name, import.meta.url), "utf8");
  const source = read("pages/admin/AdminLogRetention.jsx")
    .replace(/^import .*;\r?\n/gm, "")
    .replace("export default class", "class");
  const calls = [];
  const t = runInNewContext(
    read("text/AdminText.jsx").replace(/^export /gm, "") +
      ";LOG_RETENTION_TEXT",
  );
  const Panel = runInNewContext(
    transformSync(source, { loader: "jsx" }).code + ";AdminLogRetention",
    {
      React,
      Component: React.Component,
      styled: { section: () => "section" },
      t,
      AdminBackend: {
        log_retention: async (...args) => {
          calls.push(args);
          if (calls.length === 1) return { days: 30, count: 0, files: [] };
          if (calls.length === 2)
            return {
              days: 30,
              count: 4,
              id: "review",
              files: [
                { name: "mesh/old.log", modified: 1, bytes: 1023 },
                { name: "one.log", modified: 1, bytes: 1024 },
                { name: "half.log", modified: 1, bytes: 1536 },
                { name: "large.log", modified: 1, bytes: 1024 ** 2 },
              ],
            };
          return { removed: 4, skipped: 0, failed: 0, bytes: 1052159 };
        },
      },
    },
  );
  const panel = new Panel({ name: "Lab", url: "http://lab" });
  panel.setState = (patch) => Object.assign(panel.state, patch);
  const html = () => renderToStaticMarkup(panel.render());
  assert.match(html(), /scan logs/);
  await panel.run("remove");
  assert.equal(calls.length, 0);
  await panel.run("scan");
  assert.doesNotMatch(html(), /remove now/);
  await panel.run("scan");
  assert.match(html(), /mesh\/old.log/);
  assert.ok(html().includes((1023).toLocaleString() + " B"));
  assert.match(html(), /1 K/);
  assert.ok(html().includes((1.5).toLocaleString() + " K"));
  assert.match(html(), /<td>1 M<\/td>/);
  assert.match(html(), /\(1 M\) from Lab/);
  assert.match(html(), /remove now/);
  await panel.run("remove");
  assert.deepEqual(calls[2], ["remove", "http://lab", "review"]);
  assert.match(html(), /Removed 4 \(1 M\)/);
  assert.doesNotMatch(html(), /remove now/);
});
