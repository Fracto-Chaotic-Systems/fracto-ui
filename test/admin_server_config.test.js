import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { setImmediate } from "node:timers";
import React from "react";
import { transformSync } from "esbuild";
import { configuration_change } from "../src/backend/ServerConfiguration.js";
import { server_configuration_plugin } from "../scripts/server_configuration_plugin.js";

const read = name => fs.readFileSync(new URL("../src/" + name, import.meta.url), "utf8");
const T = vm.runInNewContext(read("text/AdminText.jsx").replace(/^export /gm, "") + "; SERVER_CONFIG_TEXT");
const source = read("pages/admin/AdminServerConfig.jsx").replace(/^import .*;\r?\n/gm, "").replace("export default function", "function");
function harness(status, request) {
  const state = [status], calls = [], effects = [], updates = [];
  let index = 0;
  const Config = vm.runInNewContext(transformSync(source, { loader: "jsx" }).code + ";AdminServerConfig", {
    React, T, styled: { section: () => "section" }, location: { port: "3000" }, crypto: { getRandomValues: bytes => bytes.fill(11) },
    useCallback: f => f, useEffect(effect) { effects.push(effect); },
    useState(initial) { const key=index++; if (state[key] === undefined) state[key]=initial; return [state[key], value => { updates.push(key); state[key]=typeof value === "function" ? value(state[key]) : value; }]; },
    service_origin: service => "http://local/" + service,
    request_json: async (url, options) => {
      calls.push({ url, options });
      if (request) return request(url, options);
      if (url.endsWith("/validate")) return { valid: true, issues: [] };
      if (url.endsWith("/save")) return { failed: [] };
      return status;
    },
    configuration_change, AbortSignal,
  });
  const render = server_url => { index=0; return Config({ server_url }); };
  return { render, calls, state, effects, updates };
}
function elements(tree, predicate) {
  const result=[];
  function walk(node) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (predicate(node)) result.push(node);
    React.Children.forEach(node.props?.children, walk);
  }
  walk(tree); return result;
}
const status = () => ({ protocol:1, local:true, csrf:"csrf-proof", server_id:"installation", boot_id:"boot", revision:"revision", restart_required:false, services:{main:{available:true}}, variables:[
  { name:"FRACTO_SERVER_NAME", type:"string", registered:true, sensitive:false, saved:"Before", active:"Before", default:null, source:"deployment_environment", application:"live", scopes:{main:{value:"Before",has_value:true}}, issues:[], read_only:false },
  { name:"FRACTO_OIDC_CLIENT_SECRET", type:"string", registered:true, sensitive:true, saved:null, active:null, default:null, has_value:true, source:"deployment_environment", application:"application_restart", scopes:{main:{value:null,has_value:true}}, issues:[], read_only:false },
] });

test("local config editing requires validation and sends server identity plus CSRF; remote selection has no controls", async () => {
  const h=harness(status());
  let tree=h.render(null);
  let save=elements(tree,n=>n.type==="button" && n.props.children===T.save)[0];
  assert.equal(save.props.disabled,true);
  const action=elements(tree,n=>n.type==="select" && n.props["aria-label"]==="FRACTO_SERVER_NAME action")[0];
  action.props.onChange({target:{value:"set"}});
  tree=h.render(null);
  const input=elements(tree,n=>n.type==="input" && n.props["aria-label"]==="FRACTO_SERVER_NAME")[0];
  input.props.onChange({target:{value:"After"}});
  tree=h.render(null);
  await elements(tree,n=>n.type==="button" && n.props.children===T.preview)[0].props.onClick();
  tree=h.render(null);
  save=elements(tree,n=>n.type==="button" && n.props.children===T.save)[0];
  assert.equal(save.props.disabled,false);
  await save.props.onClick();
  const call=h.calls.find(c=>c.url.endsWith("/save"));
  const body=JSON.parse(call.options.body);
  assert.equal(call.options.headers["X-Fracto-Config-CSRF"],"csrf-proof");
  assert.match(body.request_id, /^[a-f0-9]{32}$/);
  assert.equal(body.server_id,"installation"); assert.equal(body.boot_id,"boot"); assert.equal(body.expected_revision,"revision");
  assert.deepEqual(body.changes,[{name:"FRACTO_SERVER_NAME",action:"set",value:"After"}]);
  tree=h.render("http://peer:3000");
  assert.equal(elements(tree,n=>n.type==="select").length,0);
  assert.equal(elements(tree,n=>n.type==="button" && n.props.children===T.save).length,0);
});

test("secret editor starts blank and secrets never enter a reset draft", () => {
  const h=harness(status()); let tree=h.render(null);
  const action=elements(tree,n=>n.type==="select" && n.props["aria-label"]==="FRACTO_OIDC_CLIENT_SECRET action")[0];
  action.props.onChange({target:{value:"set"}}); tree=h.render(null);
  const input=elements(tree,n=>n.type==="input" && n.props["aria-label"]==="FRACTO_OIDC_CLIENT_SECRET")[0];
  assert.equal(input.props.type,"password"); assert.equal(input.props.value,"");
  assert.deepEqual(configuration_change("FRACTO_OIDC_CLIENT_SECRET","reset","must-not-be-copied"),{name:"FRACTO_OIDC_CLIENT_SECRET",action:"reset"});
});

test("build inventory records resolved values with unknown and credential values redacted", () => {
  const plugin=server_configuration_plugin(); let artifact;
  plugin.configResolved({env:{VITE_FRACTO_PROD_URL:"https://fracto.example",VITE_PRIVATE_TOKEN:"private-build-secret",VITE_UNKNOWN:"unknown-private"}});
  plugin.generateBundle.call({emitFile(value){artifact=value;}});
  const data=JSON.parse(artifact.source);
  assert.equal(data.values.VITE_FRACTO_PROD_URL.value,"https://fracto.example");
  assert.equal(data.values.VITE_PRIVATE_TOKEN.value,null);
  assert.equal(data.values.VITE_UNKNOWN.value,null);
  assert.ok(!artifact.source.includes("private-build-secret"));
});

test("initial config loading updates state only after completion and ignores obsolete effect responses", async () => {
  const pending = [];
  const h = harness(null, () => new Promise((resolve, reject) => pending.push({ resolve, reject })));
  let tree = h.render(null);
  assert.equal(elements(tree, n => n.type === "button" && n.props.children === T.refresh)[0].props.disabled, true);
  const close = h.effects[0]();
  assert.equal(h.calls.length, 1);
  assert.deepEqual(h.updates, [], "Effect setup must not synchronously update state");
  close();
  pending[0].resolve(status());
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(h.updates, [], "Closed editors ignore late responses");

  const closeCurrent = h.effects[0]();
  assert.deepEqual(h.updates, []);
  pending[1].resolve(status());
  await new Promise(resolve => setImmediate(resolve));
  tree = h.render(null);
  assert.equal(h.state[0].server_id, "installation");
  assert.equal(elements(tree, n => n.type === "button" && n.props.children === T.refresh)[0].props.disabled, false);
  closeCurrent();
});

test("initial config loading reports an asynchronous failure and releases the loading state", async () => {
  const error = Object.assign(Error("Access required"), { code: "configuration_access_required" });
  const h = harness(null, async () => { throw error; });
  h.render(null);
  const close = h.effects[0]();
  assert.deepEqual(h.updates, []);
  await new Promise(resolve => setImmediate(resolve));
  const tree = h.render(null);
  assert.equal(h.state[1], error);
  assert.equal(elements(tree, n => n.type === "button" && n.props.children === T.refresh)[0].props.disabled, false);
  close();
});


test("lab config explains automatic access and provides no pairing controls", () => {
  const h = harness({ ...status(), access_mode: "lab" });
  const tree = h.render(null);
  assert.equal(elements(tree, n => n.type === "p" && n.props.children === T.labAccess).length, 1);
  assert.equal(elements(tree, n => n.type === "button" && /pair/i.test(String(n.props.children))).length, 0);
});
