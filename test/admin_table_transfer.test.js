import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import React from "react";

const tick = () => new Promise((r) => setImmediate(r));
function harness(backend) {
  const state = []; let index = 0, effect;
  const source = readFileSync(new URL("../src/pages/admin/AdminTableTransfer.jsx", import.meta.url), "utf8")
    .replace(/^import .*;\r?\n/gm, "").replace("export default function", "function");
  const Component = runInNewContext(transformSync(source, { loader: "jsx" }).code + ";AdminTableTransfer", {
    React, useEffect: (fn) => { effect ||= fn; },
    useState: (initial) => { const i = index++; if (!(i in state)) state[i] = initial; return [state[i], (value) => { state[i] = value; }]; },
    AdminBackend: { table_transfer: backend }, setTimeout, Date, Blob, URL, document: {},
  });
  let tree;
  const render = () => { index = 0; tree = Component(); return tree; };
  const nodes = () => {
    const all = [];
    const walk = (node) => { if (Array.isArray(node)) return node.forEach(walk); if (!React.isValidElement(node)) return; all.push(node); walk(node.props.children); };
    walk(tree); return all;
  };
  render(); effect();
  return { render, nodes, button: (label) => nodes().find((n) => n.type === "button" && n.props.children === label) };
}

test("file imports preview before apply and require an explicit authored-version choice", async () => {
  const calls = [], file = { format: "fracto-table-bundle" };
  const h = harness(async (action, body) => {
    calls.push({ action, body });
    if (action === "groups") return { groups: [{ name: "parent + child", tables: ["parent", "child"] }] };
    return body.apply ? { applied: true } : { expected: "token", summary: [{ name: "parent", inserted: 1, updated: 1, unchanged: 2 }], conflicts: [{ table: "parent", id: "[1]", columns: ["name"] }], conflict_count: 1 };
  });
  await tick(); h.render();
  const upload = h.nodes().find((n) => n.type === "input" && n.props.type === "file");
  upload.props.onChange({ target: { files: [{ size: 100, text: async () => JSON.stringify(file) }] } });
  await tick(); h.render();
  assert.equal(calls.length, 2); assert.equal(calls[1].body.apply, undefined);
  assert.equal(h.button("Import reviewed bundle").props.disabled, true);
  const choice = h.nodes().filter((n) => n.type === "input" && n.props.type === "checkbox").at(-1);
  choice.props.onChange({ target: { checked: true } }); h.render();
  assert.equal(h.button("Import reviewed bundle").props.disabled, false);
  await h.button("Import reviewed bundle").props.onClick(); h.render();
  assert.equal(calls[2].body.expected, "token"); assert.equal(calls[2].body.replace_changed, true);
  assert.equal(calls[2].body.apply, true); assert.equal(h.button("Import reviewed bundle"), undefined);
});

test("complicated merge errors are visible and leave no import action available", async () => {
  const h = harness(async (action) => {
    if (action === "groups") return { groups: [] };
    throw Object.assign(new Error("HTTP 409"), { code: "transfer_complex_merge_required" });
  });
  await tick(); h.render();
  h.nodes().find((n) => n.type === "input" && n.props.type === "file").props.onChange({ target: { files: [{ size: 2, text: async () => "{}" }] } });
  await tick(); h.render();
  assert.match(h.nodes().find((n) => n.props.role === "alert").props.children, /complicated merge.*No changes were saved/);
  assert.equal(h.button("Import reviewed bundle"), undefined);
});

test("destination collation notes are visible on a valid import preview", async () => {
  const warning = "assets: destination text collations differ; destination unique-key rules are checked.";
  const h = harness(async (action) => action === "groups" ? { groups: [] } : { expected: "token", summary: [], conflicts: [], conflict_count: 0, warnings: [warning] });
  await tick(); h.render();
  h.nodes().find((n) => n.type === "input" && n.props.type === "file").props.onChange({ target: { files: [{ size: 2, text: async () => "{}" }] } });
  await tick(); h.render();
  assert.ok(h.nodes().some((n) => n.type === "li" && n.props.children === warning));
  assert.equal(h.button("Import reviewed bundle").props.disabled, false);
});
