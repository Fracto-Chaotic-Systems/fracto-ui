import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import React from "react";
import { setImmediate } from "node:timers";
import {
  healthy_transfer_peers,
  normalize_transfer_url,
} from "../src/pages/admin/TransferPeerHealth.js";
const tick = () => new Promise((resolve) => setImmediate(resolve));

const observed = (id, status = "ready", error = null) => ({
  health: { contract_version: 1, startup_id: id, status, services: {} },
  error,
});

function fixture(
  backend = {},
  remote_health = {
    "https://mesh-peer/": observed("mesh"),
    "https://instrument-peer/": observed("instrument"),
  },
) {
  const requests = [];
  const source = readFileSync(
    new URL("../src/pages/admin/AdminLocalTransfers.jsx", import.meta.url),
    "utf8",
  )
    .replace(/^import[\s\S]*?;\r?\n/gm, "")
    .replace("export default class", "class");
  const Controller = runInNewContext(
    transformSync(source, { loader: "jsx" }).code + ";AdminLocalTransfers",
    {
      React,
      Component: class {
        constructor(props) {
          this.props = props;
        }
        setState(next, callback) {
          Object.assign(
            this.state,
            typeof next === "function" ? next(this.state) : next,
          );
          callback?.();
        }
      },
      healthy_transfer_peers,
      normalize_transfer_url,
      setInterval: () => {
        throw Error("Transfer selectors must not poll health");
      },
      fetch: () => {
        throw Error("Transfer selectors must not fetch health");
      },
      AdminBackend: {
        mesh_sync_peers: async () => {
          requests.push("meshes");
          return { peers: ["http://dev/", "https://mesh-peer/"] };
        },
        instrument_transfer_peers: async () => {
          requests.push("instruments");
          return {
            protocol_version: 1,
            peers: [{ peer: "https://instrument-peer" }],
          };
        },
        ...backend,
      },
      AppText: { get: () => "Instrument export" },
      INSTRUMENT_TRANSFER_TEXT: { title: "instrument-title" },
      MESH_SYNC_TEXT: { title: "Mesh file synchronization" },
      text: {
        title: "Mesh and instrument transfers",
        mesh_target: "Mesh synchronization partner",
        instrument_target: "Instrument export destination",
        choose: "Choose a server",
        reload: "Reload connections",
        error: "connections failed",
        empty: "no peers",
      },
      AdminDatabaseSync: "mesh-controller",
      AdminInstrumentTransfer: "instrument-controller",
    },
  );
  const controller = new Controller({
    source_url: "http://dev",
    local_health: observed("local").health,
    remote_health,
    server_labels: {
      "https://mesh-peer/": "Mesh lab",
      "https://instrument-peer/": "Music lab",
    },
  });
  const nodes = () => {
    const result = [];
    const walk = (node) => {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!React.isValidElement(node)) return;
      result.push(node);
      walk(node.props.children);
    };
    walk(controller.render());
    return result;
  };
  return { controller, nodes, requests };
}

test("a local transfer tab loads and renders only its own selector", async () => {
  for (const kind of ["meshes", "instruments"]) {
    const h = fixture();
    h.controller.props = { ...h.controller.props, kind };
    h.controller.componentDidMount();
    await tick();
    assert.deepEqual(h.requests, [kind]);
    const selectors = h.nodes().filter((node) => node.type === "select");
    assert.equal(selectors.length, 1);
    assert.match(selectors[0].props["aria-label"], kind === "meshes" ? /Mesh/ : /Instrument/);
    h.controller.componentWillUnmount();
  }
});

test("This server shows both features before a target is selected and loads separate trusted connections", async () => {
  const h = fixture();
  assert.equal(h.nodes().filter((n) => n.type === "fieldset").length, 2);
  assert.equal(h.nodes().filter((n) => n.type === "select").length, 2);
  assert.equal(
    h.nodes().some((node) => node.type === "button"),
    false,
  );
  h.controller.componentDidMount();
  await tick();
  assert.deepEqual(h.requests, ["meshes", "instruments"]);
  const previous = h.controller.props;
  h.controller.props = {
    ...previous,
    remote_health: { ...previous.remote_health },
  };
  h.controller.componentDidUpdate(previous);
  await tick();
  assert.deepEqual(h.requests, ["meshes", "instruments"]);
  assert.deepEqual(Array.from(h.controller.state.meshes.peers), [
    "https://mesh-peer",
  ]);
  assert.deepEqual(Array.from(h.controller.state.instruments.peers), [
    "https://instrument-peer",
  ]);
  assert.deepEqual(
    h
      .nodes()
      .filter((node) => node.type === "option" && node.props.value)
      .map((node) => [node.props.value, node.props.children]),
    [
      ["https://mesh-peer", "Mesh lab"],
      ["https://instrument-peer", "Music lab"],
    ],
  );
  assert.equal(
    h
      .nodes()
      .some(
        (n) =>
          n.type === "mesh-controller" || n.type === "instrument-controller",
      ),
    false,
  );
  h.controller.componentWillUnmount();
});

test("explicit target choices mount the existing controls with correct direction and independent selections", async () => {
  const h = fixture();
  h.controller.componentDidMount();
  await tick();
  h.nodes()
    .find(
      (n) =>
        n.type === "select" &&
        n.props["aria-label"] === "Instrument export destination",
    )
    .props.onChange({ target: { value: "https://instrument-peer" } });
  const instrument = h.nodes().find((n) => n.type === "instrument-controller");
  assert.equal(instrument.props.source_url, "http://dev");
  assert.equal(instrument.props.server_url, "https://instrument-peer");
  h.controller.select("meshes", "https://mesh-peer");
  assert.equal(
    h.nodes().find((n) => n.type === "mesh-controller").props.kind,
    "meshes",
  );
  assert.equal(
    h.controller.state.instruments.selected,
    "https://instrument-peer",
  );
  h.controller.select("meshes", "https://unconfigured");
  assert.equal(h.controller.state.meshes.selected, "https://mesh-peer");
  h.controller.componentWillUnmount();
});

test("connection errors retry on a server-list notification without automatically starting a transfer", async () => {
  let failed = true;
  const h = fixture({
    mesh_sync_peers: async () => {
      if (failed) throw new Error();
      return { peers: [] };
    },
  });
  h.controller.componentDidMount();
  await tick();
  assert.equal(h.controller.state.meshes.error, "connections failed");
  failed = false;
  const previous = h.controller.props;
  h.controller.props = {
    ...previous,
    remote_health: { ...previous.remote_health },
  };
  h.controller.componentDidUpdate(previous);
  await tick();
  assert.equal(h.controller.state.meshes.error, "");
  assert.ok(
    h.nodes().some((n) => n.type === "p" && n.props.children === "no peers"),
  );
  assert.equal(h.controller.state.meshes.selected, "");
  h.controller.componentWillUnmount();
});

test("a newer connection reload wins and unmounted panels ignore late responses", async () => {
  const pending = [];
  const h = fixture({
    mesh_sync_peers: () => new Promise((resolve) => pending.push(resolve)),
  });
  h.controller.componentDidMount();
  const second = h.controller.load("meshes");
  pending[1]({ peers: ["https://new"] });
  await second;
  pending[0]({ peers: ["https://old"] });
  await tick();
  assert.deepEqual(Array.from(h.controller.state.meshes.peers), [
    "https://new",
  ]);
  const third = h.controller.load("meshes");
  h.controller.componentWillUnmount();
  pending[2]({ peers: ["https://late"] });
  await third;
  assert.deepEqual(Array.from(h.controller.state.meshes.peers), [
    "https://new",
  ]);
});

test("both dropdowns show only healthy peers, omit self aliases, and clear an unhealthy destination", async () => {
  const peers = [
    "http://dev/",
    "http://dev-alias",
    "https://ec2",
    "http://offline",
    "http://starting",
    "http://unknown",
  ];
  const h = fixture(
    {
      mesh_sync_peers: async () => ({ peers }),
      instrument_transfer_peers: async () => ({
        protocol_version: 1,
        peers: peers.map((peer) => ({ peer })),
      }),
    },
    {
      "http://dev/": observed("local"),
      "http://dev-alias/": observed("local"),
      "https://ec2/": observed("ec2"),
      "http://offline/": observed("offline", "ready", "offline"),
      "http://starting/": observed("starting", "starting"),
    },
  );
  h.controller.componentDidMount();
  await tick();
  for (const select of h.nodes().filter((node) => node.type === "select"))
    assert.deepEqual(
      React.Children.toArray(select.props.children).map(
        (node) => node.props.value,
      ),
      ["", "https://ec2"],
    );
  h.controller.select("instruments", "http://dev-alias");
  assert.equal(h.controller.state.instruments.selected, "");
  h.controller.select("instruments", "https://ec2");
  assert.ok(h.nodes().some((node) => node.type === "instrument-controller"));
  const update = (remote_health) => {
    const previous = h.controller.props;
    h.controller.props = { ...previous, remote_health };
    h.controller.componentDidUpdate(previous);
  };
  update({
    ...h.controller.props.remote_health,
    "https://ec2/": observed("ec2", "degraded"),
  });
  assert.equal(h.controller.state.instruments.selected, "");
  assert.equal(
    h.nodes().some((node) => node.type === "instrument-controller"),
    false,
  );
  update({
    ...h.controller.props.remote_health,
    "https://ec2/": observed("ec2"),
  });
  assert.equal(h.controller.state.instruments.selected, "");
  h.controller.componentWillUnmount();
});
