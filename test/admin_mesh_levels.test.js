import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import React from "react";
import { randomUUID, webcrypto } from "node:crypto";
import { normalize_levels } from "@fracto/sdk/terrain/LevelAssignment.js";
import { assigned_meshes_complete } from "../src/pages/tiles/MeshBrowserSupport.js";

const text = runInNewContext(
  readFileSync(
    new URL("../src/text/AdminText.jsx", import.meta.url),
    "utf8",
  ).replace(/^export /gm, "") + ";MESH_LEVEL_TEXT",
);
function harness(backend, props = {}, crypto = { randomUUID }) {
  const source = readFileSync(
    new URL("../src/pages/admin/AdminMeshLevels.jsx", import.meta.url),
    "utf8",
  )
    .replace(/^import[\s\S]*?;\r?\n/gm, "")
    .replace("export default class", "class");
  const Mesh = runInNewContext(
    transformSync(source, { loader: "jsx" }).code + ";AdminMeshLevels",
    {
      React,
      AdminMeshOnboarding: "mesh-onboarding",
      Component: class {
        constructor(props) {
          this.props = props;
        }
        setState(next) {
          Object.assign(
            this.state,
            typeof next === "function" ? next(this.state) : next,
          );
        }
      },
      PropTypes: { string: () => {} },
      AdminBackend: backend,
      TilesBackend: backend,
      AbortController,
      normalize_levels,
      meshAccessError: () => null,
      t: text,
      crypto,
      setInterval: () => 1,
      clearInterval() {},
    },
  );
  const instance = new Mesh(props);
  instance.mounted = true;
  return instance;
}
function elements(element) {
  if (!element || typeof element !== "object") return [];
  return [
    element,
    ...React.Children.toArray(element.props?.children).flatMap(elements),
  ];
}
const view = () => ({
  local: {
    revision: "r1",
    membership_revision: "g1",
    levels: [12],
    effective_levels: [12],
    busy: false,
    pending: false,
  },
  members: [
    {
      id: "B",
      url: "https://b.example",
      levels: [13],
      effective_levels: [13],
      reachable: true,
    },
  ],
});

test("local editor reads server state and saves only local levels and revisions", async () => {
  const calls = [],
    initial = view();
  const ui = harness({
    mesh_levels: async (action, body) => {
      calls.push({ action, body });
      return action === "status"
        ? initial
        : {
            ...initial,
            local: { ...initial.local, levels: [] },
            operation: { phase: "committed" },
          };
    },
  });
  await ui.request();
  assert.equal(ui.state.value, "12");
  ui.setState({ value: "" });
  await ui.save();
  assert.equal(calls[0].action, "status");
  assert.equal(Object.keys(calls[0].body).length, 0);
  const { body } = calls[1];
  assert.deepEqual(Array.from(body.levels), []);
  assert.equal(body.expected_revision, "r1");
  assert.equal(body.membership_revision, "g1");
  assert.equal("server_url" in body, false);
  assert.equal("remote" in body, false);
  assert.equal(ui.state.saved, true);
});

test("completion requires every assigned level, independent of the replica", () => {
  const s = {
    v3_operator: true,
    assigned_levels: [3, 8],
    fresh: { counts: { 3: 20, 8: 6249 } },
    level_inventory: [
      { level: 3, ready: 20 },
      { level: 8, ready: 6249 },
    ],
  };
  assert.equal(assigned_meshes_complete(s), true);
  for (const patch of [
    { assigned_levels: [] },
    { job: {} },
    { assignment_pending: true },
    { v3_operator: false },
    { assigned_levels: [3, 8, 9] },
    { level_inventory: undefined },
  ])
    assert.equal(assigned_meshes_complete({ ...s, ...patch }), false);
  s.level_inventory[1].ready--;
  assert.equal(assigned_meshes_complete(s), false);
});

test("busy local operators can add levels and never request peer approval", async () => {
  const initial = view();
  initial.local.operator_v3 = { enabled: true, local: true };
  initial.local.busy = true;
  const calls = [];
  const ui = harness({
    mesh_levels: async (action, body) => {
      if (action === "status") return initial;
      assert.equal(body.local, true);
      calls.push(action);
      return action === "prepare"
        ? { count: 1, scanned: 1 }
        : {
            local: { ...initial.local, levels: body.levels },
            members: [],
            operation: { phase: "committed" },
          };
    },
  });
  await ui.request();
  const blocked = () =>
    elements(ui.render()).find((e) => e.props.children === text.save).props
      .disabled;
  ui.setState({ value: "9", dirty: true });
  assert.equal(blocked(), true);
  ui.setState({ value: "9,12", dirty: true });
  assert.equal(blocked(), false);
  await ui.save();
  assert.deepEqual(calls, ["prepare", "prepare", "save"]);
  assert.equal(ui.state.saved, true);
});

test("operator adds level 8 after all preparation pages and sees the saved assignment", async () => {
  const initial = view(),
    calls = [];
  initial.local.levels = [3, 4, 5, 6, 7];
  initial.local.operator_v3 = { enabled: true };
  const ui = harness({
    mesh_levels: async (action, body) => {
      if (action === "status") return initial;
      assert.equal(body.expected_revision, "r1");
      if (action === "prepare") {
        calls.push([body.level, body.offset]);
        return body.level
          ? { count: 129, scanned: body.offset ? 129 : 128 }
          : { enabled: true };
      }
      assert.equal(action, "save");
      calls.push(Array.from(body.levels));
      return {
        local: { ...initial.local, levels: body.levels },
        members: [],
        operation: { phase: "committed" },
      };
    },
  });
  await ui.request();
  ui.setState({ value: "3, 4, 5, 6, 7, 8", dirty: true });
  await ui.save();
  assert.deepEqual(calls, [
    [0, 0],
    [8, 0],
    [8, 128],
    [3, 4, 5, 6, 7, 8],
  ]);
  assert.equal(ui.state.saved, true);
  assert.equal(ui.state.value, "3, 4, 5, 6, 7, 8");
});

test("remote server view has no edit controls and links to that server", async () => {
  const ui = harness(
    { mesh_levels: async () => view() },
    { url: "https://b.example", remoteName: "B" },
  );
  await ui.request();
  const tree = elements(ui.render());
  assert.equal(tree.filter((element) => element.type === "input").length, 0);
  assert.equal(
    tree.some(
      (element) =>
        element.type === "button" && element.props.children === text.save,
    ),
    false,
  );
  assert.equal(
    tree.some(
      (element) =>
        element.type === "a" && element.props.href === "https://b.example",
    ),
    true,
  );
});

test("polls preserve a draft, explicit reload reads server state, pending intent disables save", async () => {
  const initial = view(),
    ui = harness({ mesh_levels: async () => initial });
  await ui.request();
  ui.setState({ value: "14", dirty: true });
  initial.local.levels = [15];
  await ui.request(false);
  assert.equal(ui.state.value, "14");
  await ui.request();
  assert.equal(ui.state.value, "15");
  initial.local.pending = true;
  await ui.request();
  const save = elements(ui.render()).find(
    (element) =>
      element.type === "button" && element.props.children === text.save,
  );
  assert.equal(save.props.disabled, true);
});

test("level saving works on LAN origins without crypto.randomUUID", async () => {
  let saved;
  const initial = view();
  const ui = harness(
    {
      mesh_levels: async (action, body) => {
        if (action === "status") return initial;
        saved = body;
        return { ...initial, operation: { phase: "committed" } };
      },
    },
    {},
    { getRandomValues: (value) => webcrypto.getRandomValues(value) },
  );
  await ui.request();
  await ui.save();
  assert.match(saved.request_id, /^[a-f0-9]{32}$/);
  assert.equal(ui.state.saved, true);
});

test("unrestricted legacy peer levels are displayed as all levels, not paused", async () => {
  const initial = view();
  initial.members[0].levels = null;
  const ui = harness(
    { mesh_levels: async () => initial },
    { url: "https://b.example", remoteName: "B" },
  );
  await ui.request();
  const content = elements(ui.render())
    .flatMap((element) => React.Children.toArray(element.props?.children))
    .filter((child) => typeof child === "string")
    .join(" ");
  assert.ok(content.includes(text.unrestricted));
});

test("local membership coordination disables level editing but remote views expose no onboarding controls", async () => {
  const state = view();
  state.local.membership_pending = true;
  const local = harness({ mesh_levels: async () => state });
  await local.request();
  const tree = elements(local.render());
  assert.equal(tree.find((e) => e.type === "input").props.disabled, true);
  assert.equal(
    tree.find((e) => e.type === "button" && e.props.children === text.save)
      .props.disabled,
    true,
  );
  assert.equal(tree.filter((e) => e.type === "mesh-onboarding").length, 1);
  const remote = harness(
    { mesh_levels: async () => state },
    { url: "https://b.example" },
  );
  await remote.request();
  assert.equal(
    elements(remote.render()).filter((e) => e.type === "mesh-onboarding")
      .length,
    0,
  );
});

test("replication edits survive polling, use local revision and leave duty untouched", async () => {
  const initial = view(),
    calls = [];
  initial.local.operator_v3 = { enabled: true, local: true };
  initial.local.busy = true;
  const replication = {
    stats: { pending: 210 },
    limits: { batch: 64, parallel: 8 },
    settings: { batch: 32, parallel: 4, revision: "a" },
  };
  const backend = {
    mesh_production: async () => ({ replication }),
    mesh_levels: async (action, body) => {
      if (action === "status") return initial;
      calls.push([action, { ...body }]);
      replication.settings = { ...body, revision: "b" };
      return replication;
    },
  };
  const ui = harness(backend);
  await ui.request();
  await ui.monitorReplication();
  ui.setState({ value: "12, 14", dirty: true });
  const inputs = () =>
    elements(ui.render()).filter((e) => e.props?.type === "number");
  const apply = () =>
    elements(ui.render()).find((e) => e.props?.children === text.copyApply);
  assert.deepEqual(
    inputs().map((e) => e.props.value),
    [32, 4],
  );
  inputs()[0].props.onChange({ target: { value: "65" } });
  assert.equal(apply().props.disabled, true);
  inputs()[0].props.onChange({ target: { value: "48" } });
  await ui.request(false);
  assert.deepEqual(
    inputs().map((e) => e.props.value),
    [48, 4],
  );
  inputs()[1].props.onChange({ target: { value: "6" } });
  await apply().props.onClick();
  assert.deepEqual(calls, [
    ["replication", { batch: 48, parallel: 6, revision: "a" }],
  ]);
  assert.equal(ui.state.value, "12, 14");
  assert.equal(ui.state.dirty, true);
  assert.equal(ui.state.copySaved, true);
  inputs()[1].props.onChange({ target: { value: "1" } });
  replication.settings = { batch: 24, parallel: 2, revision: "c" };
  await ui.monitorReplication();
  assert.equal(apply().props.disabled, true);
  elements(ui.render())
    .find((e) => e.props?.children === text.copyReset)
    .props.onClick();
  assert.deepEqual(
    inputs().map((e) => e.props.value),
    [24, 2],
  );
  const remote = harness(backend, { url: "https://b.example" });
  await remote.request();
  await remote.monitorReplication();
  assert.ok(!elements(remote.render()).some((e) => e.props?.type === "number"));
  delete replication.limits;
  await ui.monitorReplication();
  assert.equal(inputs().length, 0);
});

test("paired sharing compares both senders without exposing legacy permission controls", () => {
  const source = readFileSync(
    new URL("../src/pages/admin/AdminMeshSharing.jsx", import.meta.url),
    "utf8",
  )
    .replace(/^import[\s\S]*?;\r?\n/gm, "")
    .replace("export default class", "class");
  const Sharing = runInNewContext(
    transformSync(source, { loader: "jsx" }).code + ";AdminMeshSharing",
    {
      React,
      Component: React.Component,
      PropTypes: { string: {} },
      styled: { section: () => "section" },
      t: { batch: "Meshes per batch", parallelBatches: "Parallel batches" },
    },
  );
  const ui = new Sharing({ url: "https://b.example" });
  const sender = (batch, parallel) => ({
    operatorTuning: true,
    settings: { batch, parallel, enabled: true, direction: "both" },
    stats: {},
  });
  ui.state = { local: sender(32, 4), remote: sender(48, 6) };
  const rows = elements(ui.render());
  assert.ok(!rows.some((e) => e.type === "form"));
  assert.deepEqual(
    rows
      .filter((e) => e.type === "td" && typeof e.props.children === "number")
      .map((e) => e.props.children),
    [32, 48, 4, 6],
  );
  ui.state.local.operatorTuning = false;
  assert.ok(elements(ui.render()).some((e) => e.type === "form"));
});

test("operator copy diagnostics show a failed code, corrective action and current pending counts",async()=>{
  const initial=view();
  initial.local.operator_v3={enabled:true,local:true};
  initial.issue={code:"mesh_operator_mismatch"};
  const ui=harness({
    mesh_levels:async()=>initial,
    mesh_production:async()=>({replication:{stats:{pending:104551,retrying:12,conflicts:0,
      lastIssue:{issue:"mesh_replica_index",level:12,code:"033000000000",at:Date.now()}}}}),
  });
  await ui.request();
  await ui.monitorReplication();
  const content=elements(ui.render()).flatMap(e=>React.Children.toArray(e.props?.children))
    .filter(v=>typeof v==="string" || typeof v==="number").join(" ");
  assert.match(content,/104551/);
  assert.match(content,/033000000000/);
  assert.match(content,/numerical index/);
  assert.match(content,/mesh_operator_mismatch/);
  ui.componentWillUnmount();
});
