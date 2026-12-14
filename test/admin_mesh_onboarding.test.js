import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import React from "react";
import { randomUUID } from "node:crypto";
const text = runInNewContext(
  readFileSync(
    new URL("../src/text/AdminText.jsx", import.meta.url),
    "utf8",
  ).replace(/^export /gm, "") + ";MESH_ONBOARDING_TEXT",
);
function harness(backend) {
  const source = readFileSync(
    new URL("../src/pages/admin/AdminMeshOnboarding.jsx", import.meta.url),
    "utf8",
  )
    .replace(/^import[\s\S]*?;\r?\n/gm, "")
    .replace("export default class", "class");
  const UI = runInNewContext(
    transformSync(source, { loader: "jsx" }).code + ";AdminMeshOnboarding",
    {
      React,
      Component: class {
        setState(next) {
          Object.assign(
            this.state,
            typeof next === "function" ? next(this.state) : next,
          );
        }
      },
      AdminBackend: backend,
      meshAccessError: () => null,
      t: text,
      crypto: { randomUUID },
      location: { origin: "http://local.lab:3000" },
      setInterval: () => 1,
      clearInterval() {},
    },
  );
  const ui = new UI();
  ui.mounted = true;
  return ui;
}
const view = (joining = false) => ({
  local: {
    id: joining ? "D" : "A",
    levels: joining ? [] : [11],
    members: joining ? ["D"] : ["A", "B", "C"],
    busy: false,
    hold: null,
    pending: false,
    membership_pending: false,
    membership: {
      requests: [],
      managed: !joining,
      address: joining ? undefined : "http://existing.lab:3000",
    },
  },
});
function elements(element) {
  if (!element || typeof element !== "object") return [];
  return [
    element,
    ...React.Children.toArray(element.props?.children).flatMap(elements),
  ];
}

test("invitation UI shows only a one-time code and the reachable server address", async () => {
  const state = view(),
    calls = [],
    code = "c".repeat(64);
  const ui = harness({
    mesh_levels: async (action, body) => {
      calls.push({ action, body });
      return action === "membership/invite"
        ? { code, url: body.url, expires_at: Date.now() + 600000 }
        : state;
    },
  });
  await ui.refresh();
  assert.equal(ui.state.address, "http://existing.lab:3000");
  await ui.action("invite", { url: ui.state.address });
  const input = elements(ui.render()).find(
    (e) => e.type === "input" && e.props["aria-label"] === text.invitation_code,
  );
  assert.equal(input.props.value, code);
  assert.equal(input.props.readOnly, true);
  assert.equal(
    calls.find((c) => c.action === "membership/invite").body.url,
    state.local.membership.address,
  );
  state.local.membership.invitation = { used: true };
  await ui.refresh();
  assert.equal(ui.state.invitation, null);
});

test("a new server sends its own join request and stays visibly paused while awaiting approval", async () => {
  const state = view(true),
    calls = [];
  const ui = harness({
    mesh_levels: async (action, body) => {
      calls.push({ action, body });
      if (action === "membership/join") {
        state.local.membership_pending = true;
        state.local.membership.join = {
          id: body.request_id,
          phase: "accepted",
        };
      }
      return state;
    },
  });
  await ui.refresh();
  ui.setState({
    address: "http://new.lab:3000",
    group: "http://existing.lab:3000",
    code: "a".repeat(64),
  });
  const button = elements(ui.render()).find(
    (e) => e.type === "button" && e.props.children === text.join,
  );
  await button.props.onClick();
  const payload = calls.find((c) => c.action === "membership/join").body;
  assert.equal(payload.url, "http://new.lab:3000");
  assert.equal(payload.group_url, "http://existing.lab:3000");
  assert.equal("levels" in payload, false);
  assert.equal("server_url" in payload, false);
  assert.equal(ui.state.code, "");
  assert.equal(ui.state.view.local.membership_pending, true);
  assert.ok(
    elements(ui.render()).some(
      (e) =>
        e.props?.role === "status" &&
        e.props.children === text.join_state.accepted,
    ),
  );
});

test("approving membership submits only the selected request and disables edits during coordination", async () => {
  const state = view(),
    calls = [];
  state.local.membership.requests = [
    {
      id: "request",
      candidate: { url: "http://new.lab:3000", id: "D" },
      phase: "requested",
    },
  ];
  const ui = harness({
    mesh_levels: async (action, body) => {
      calls.push({ action, body });
      if (action === "membership/approve")
        state.local.membership_pending = true;
      return state;
    },
  });
  await ui.refresh();
  const approve = elements(ui.render()).find(
    (e) => e.type === "button" && e.props.children === text.approve,
  );
  await approve.props.onClick();
  assert.equal(
    calls.find((c) => c.action === "membership/approve").body.id,
    "request",
  );
  const rendered = elements(ui.render());
  assert.equal(
    rendered.find(
      (e) => e.type === "button" && e.props.children === text.approve,
    ).props.disabled,
    true,
  );
  assert.equal(
    rendered.find(
      (e) => e.type === "input" && e.props["aria-label"] === text.address,
    ).props.disabled,
    true,
  );
});
