import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";

function harness(backend, stored = null, kind = "database", catalogs = null) {
  const source = readFileSync(
    new URL("../src/pages/admin/AdminDatabaseSync.jsx", import.meta.url),
    "utf8",
  )
    .replace(/^import[\s\S]*?;\r?\n/gm, "")
    .replace(
      "export default class AdminDatabaseSync",
      "class AdminDatabaseSync",
    );
  const prop = () => prop;
  prop.isRequired = prop;
  const saved = new Map(
    stored
      ? [
          [
            `${kind === "meshes" ? "mesh" : "database"}-sync:http://peer`,
            stored,
          ],
        ]
      : [],
  );
  const Sync = runInNewContext(
    transformSync(source, { loader: "jsx" }).code + ";AdminDatabaseSync",
    {
      Component: class {
        constructor(props) {
          this.props = props;
        }
        setState(next) {
          Object.assign(this.state, next);
        }
      },
      PropTypes: new Proxy({}, { get: () => prop }),
      React: {
        Fragment: "fragment",
        createElement: (type, props, ...children) => ({
          type,
          props,
          children,
        }),
      },
      CoolButton: "button",
      AdminBackend: backend,
      text: catalogs?.database || {
        errors: {
          invalid_sync_peer_configuration: "Use a JSON peer map, not true",
          sync_job_not_found: "Run a fresh preview",
          default: "sync error",
        },
      },
      MESH_SYNC_TEXT: catalogs?.meshes || {
        errors: {
          invalid_sync_peer_configuration: "Use a JSON peer map, not true",
          sync_job_not_found: "Run a fresh preview",
          default: "mesh sync error",
        },
      },
      sessionStorage: {
        getItem: (k) => saved.get(k),
        setItem: (k, v) => saved.set(k, v),
        removeItem: (k) => saved.delete(k),
      },
      setInterval: () => 1,
      clearInterval: () => {},
    },
  );
  const component = new Sync({ server_url: "http://peer/", kind });
  return { component, saved };
}
const tick = () => new Promise((resolve) => setImmediate(resolve));

test("mesh cancellation remains busy until authoritative cleanup and then permits a fresh preview", async () => {
  const calls = [];
  const { component } = harness(
    {
      mesh_sync_cancel: async (id) => {
        calls.push(id);
        return { id, status: "cancelling" };
      },
      mesh_sync_job: async (id) => ({ id, status: "cancelled" }),
    },
    null,
    "meshes",
  );
  component.active = true;
  component.state.job = { id: "plan", status: "checking" };
  component.job_id = "plan";
  await component.cancel();
  assert.equal(component.state.job.status, "cancelling");
  assert.deepEqual(calls, ["plan"]);
  await component.refresh();
  assert.equal(component.state.job.status, "cancelled");
  await component.refresh();
  assert.equal(component.state.job.status, "cancelled");
});

test("mesh validation progress shows the actual phase, total and cached receipts rather than the earlier scan total", () => {
  const source = readFileSync(
    new URL("../src/text/AdminText.jsx", import.meta.url),
    "utf8",
  ).replace(/^export /gm, "");
  const catalogs = runInNewContext(
    source + ";({database:DATABASE_SYNC_TEXT,meshes:MESH_SYNC_TEXT})",
  );
  const { component } = harness({}, null, "meshes", catalogs);
  component.state.loading = false;
  component.state.configured = true;
  component.state.job = {
    status: "checking",
    phase: "Old scan count: 131088",
    inventory_progress: {
      stage: "validating",
      side: "local",
      files_checked: 20,
      files_total: 100,
      trusted: 19,
      verified: 1,
    },
  };
  const view = component.render();
  const nodes = [];
  const visit = (node) => {
    if (node && typeof node === "object") {
      nodes.push(node);
      for (const child of node.children || []) visit(child);
    }
  };
  visit(view);
  const progress = nodes.find((node) => node.type === "progress");
  assert.equal(progress.props.value, 20);
  assert.equal(progress.props.max, 100);
  const rendered = JSON.stringify(view);
  assert.ok(rendered.includes(catalogs.meshes.inventory_validating_local));
  assert.ok(rendered.includes(catalogs.meshes.trusted));
  assert.ok(!rendered.includes("Old scan count"));
});

test("metadata preview shows catalog progress and network failures include an actionable code and phase", () => {
  const source = readFileSync(
    new URL("../src/text/AdminText.jsx", import.meta.url),
    "utf8",
  ).replace(/^export /gm, "");
  const catalogs = runInNewContext(
    source + ";({database:DATABASE_SYNC_TEXT,meshes:MESH_SYNC_TEXT})",
  );
  const { component } = harness({}, null, "meshes", catalogs);
  component.state.job = {
    status: "checking",
    inventory_progress: {
      stage: "catalog",
      side: "local",
      files_checked: 5000,
      files_total: 131088,
      trusted: 629,
      verified: 0,
    },
  };
  const nodes = [];
  const visit = (node) => {
    if (node && typeof node === "object") {
      nodes.push(node);
      for (const child of node.children || []) visit(child);
    }
  };
  const view = component.render();
  visit(view);
  const bar = nodes.find((n) => n.type === "progress");
  assert.equal(bar.props.value, 5000);
  assert.equal(bar.props.max, 131088);
  assert.ok(
    JSON.stringify(view).includes(catalogs.meshes.inventory_catalog_local),
  );
  assert.ok(
    !JSON.stringify(view).includes(catalogs.meshes.inventory_validating_local),
  );
  component.state.job = {
    status: "failed",
    error: "mesh_connection_failed",
    failure_phase: "Comparing mesh inventory pages",
  };
  const failed = JSON.stringify(component.render());
  assert.ok(failed.includes(catalogs.meshes.errors.mesh_connection_failed));
  assert.ok(failed.includes("mesh_connection_failed"));
  assert.ok(failed.includes("Comparing mesh inventory pages"));
});

test("mesh transfer throughput is rendered only for a finite acknowledged-file rate", () => {
  const { component } = harness({}, null, "meshes");
  component.state.job = {
    status: "applying",
    performance: { files_per_second: 2.75 },
  };
  assert.ok(JSON.stringify(component.render()).includes("2.8"));
  component.state.job.performance.files_per_second = NaN;
  assert.ok(!JSON.stringify(component.render()).includes("2.8"));
});

test("rejected sync peer credentials use the real actionable text in both panels", async () => {
  const source = readFileSync(
    new URL("../src/text/AdminText.jsx", import.meta.url),
    "utf8",
  ).replace(/^export /gm, "");
  const catalogs = runInNewContext(
    source + ";({database:DATABASE_SYNC_TEXT,meshes:MESH_SYNC_TEXT})",
  );
  for (const kind of ["database", "meshes"]) {
    const prefix = kind === "meshes" ? "mesh_sync" : "database_sync";
    const h = harness(
      {
        [`${prefix}_peers`]: async () => {
          throw Error("HTTP 403: sync_peer_unauthorized");
        },
      },
      null,
      kind,
      catalogs,
    );
    h.component.componentDidMount();
    await tick();
    assert.equal(
      h.component.state.error,
      catalogs[kind].errors.sync_peer_unauthorized,
    );
    assert.match(h.component.state.error, /FRACTO_DATABASE_SYNC_PEERS/);
    assert.match(h.component.state.error, /recreate/);
    h.component.componentWillUnmount();
  }
});

test("a remembered job lost after restart is cleared and requests a fresh preview in both panels", async () => {
  for (const kind of ["database", "meshes"]) {
    const prefix = kind === "meshes" ? "mesh_sync" : "database_sync";
    let polls = 0;
    const h = harness(
      {
        [`${prefix}_peers`]: async () => ({ peers: ["http://peer"] }),
        [`${prefix}_job`]: async () => {
          polls++;
          throw Error("HTTP 404: sync_job_not_found");
        },
        [`${prefix}_preview`]: async () => ({
          id: "fresh",
          status: "checking",
        }),
      },
      "old",
      kind,
    );
    h.component.componentDidMount();
    await tick();
    assert.equal(h.component.state.error, "Run a fresh preview");
    assert.equal(h.component.state.job, null);
    assert.equal(h.component.job_id, null);
    assert.equal(h.saved.size, 0);
    await h.component.refresh();
    assert.equal(polls, 1);
    await h.component.preview();
    assert.equal(h.component.job_id, "fresh");
    assert.equal(h.component.state.error, null);
    h.component.componentWillUnmount();
  }
});

test("a temporary status request failure retains the job so polling can recover", async () => {
  let polls = 0;
  const h = harness(
    {
      database_sync_peers: async () => ({ peers: ["http://peer"] }),
      database_sync_job: async () => {
        if (++polls === 1) throw Error("HTTP 502");
        return { id: "active", status: "ready", conflicts: [] };
      },
    },
    "active",
  );
  h.component.componentDidMount();
  await tick();
  assert.equal(h.component.job_id, "active");
  await h.component.refresh();
  assert.equal(h.component.state.job.status, "ready");
  assert.equal(h.component.state.error, null);
  h.component.componentWillUnmount();
});

test("invalid boolean configuration shows an actionable error in both sync panels", async () => {
  for (const kind of ["database", "meshes"]) {
    const prefix = kind === "meshes" ? "mesh_sync" : "database_sync";
    const h = harness(
      {
        [`${prefix}_peers`]: async () => {
          throw Error("HTTP 503: invalid_sync_peer_configuration");
        },
      },
      null,
      kind,
    );
    h.component.componentDidMount();
    await tick();
    assert.equal(h.component.state.error, "Use a JSON peer map, not true");
    assert.equal(h.component.state.configured, false);
    assert.equal(h.component.state.loading, false);
    h.component.componentWillUnmount();
  }
});

test("mesh controls use the separate file-sync endpoints and remember their own job", async () => {
  const calls = [];
  const h = harness(
    {
      mesh_sync_peers: async () => ({ peers: ["http://peer"] }),
      mesh_sync_preview: async (url) => {
        calls.push(["preview", url]);
        return { id: "mesh-plan", status: "ready", conflicts: [] };
      },
      mesh_sync_apply: async (...args) => {
        calls.push(["apply", ...args]);
        return { id: "mesh-plan", status: "applying" };
      },
    },
    null,
    "meshes",
  );
  h.component.componentDidMount();
  await tick();
  await h.component.preview();
  assert.equal(h.saved.get("mesh-sync:http://peer"), "mesh-plan");
  assert.equal(h.saved.has("database-sync:http://peer"), false);
  await h.component.apply();
  assert.deepEqual(calls, [
    ["preview", "http://peer/"],
    ["apply", "mesh-plan", undefined],
  ]);
  h.component.componentWillUnmount();
});

test("a lost apply response reattaches to the server job instead of offering a duplicate apply", async () => {
  const h = harness({
    database_sync_peers: async () => ({ peers: ["http://peer"] }),
    database_sync_apply: async () => {
      throw Error("lost response");
    },
    database_sync_job: async () => ({ id: "plan", status: "completed" }),
  });
  h.component.componentDidMount();
  await tick();
  h.component.remember("plan");
  h.component.state.job = { id: "plan", status: "ready", conflicts: [] };
  await h.component.apply();
  assert.equal(h.component.state.job.status, "checking");
  await h.component.refresh();
  assert.equal(h.component.state.job.status, "completed");
  h.component.componentWillUnmount();
});

test("conflicting rows require explicit preference and only submit the plan ID and chosen server", async () => {
  const calls = [];
  const h = harness({
    database_sync_peers: async () => ({ peers: ["http://peer"] }),
    database_sync_apply: async (...args) => {
      calls.push(args);
      return { id: "plan", status: "applying" };
    },
  });
  h.component.componentDidMount();
  await tick();
  assert.equal(h.component.state.configured, true);
  h.component.state.job = {
    id: "plan",
    status: "ready",
    conflicts: [{ table: "a" }],
  };
  await h.component.apply();
  assert.equal(calls.length, 0);
  h.component.state.preferred = "remote";
  await h.component.apply();
  assert.deepEqual(calls, [["plan", "remote"]]);
  assert.equal(h.component.state.job.status, "applying");
  h.component.componentWillUnmount();
});

test("revisiting a server reattaches to its job and ignores responses after selection changes", async () => {
  let complete;
  const h = harness(
    {
      database_sync_peers: async () => ({ peers: ["http://peer"] }),
      database_sync_job: (id) => {
        assert.equal(id, "remembered");
        return new Promise((resolve) => {
          complete = resolve;
        });
      },
    },
    "remembered",
  );
  h.component.componentDidMount();
  await h.component.refresh(); // overlapping request is skipped
  h.component.componentWillUnmount();
  complete({ id: "remembered", status: "completed" });
  await tick();
  assert.equal(h.component.state.job, null);
});

test("sync backend sends browser-authenticated narrow requests without peer secrets", async () => {
  const calls = [];
  const source = readFileSync(
    new URL("../src/backend/AdminBackend.jsx", import.meta.url),
    "utf8",
  )
    .replace(/^import[\s\S]*?;\r?\n/gm, "")
    .replace("export class AdminBackend", "class AdminBackend")
    .replace(/^export default .*;$/gm, "");
  const Backend = runInNewContext(source + ";AdminBackend", {
    service_origin: () => "http://admin",
    request_json: async (url, options) => {
      calls.push({ url, options });
    },
  });
  await Backend.database_sync_preview("http://peer");
  await Backend.database_sync_apply("plan", "local");
  await Backend.database_sync_job("plan");
  assert.equal(calls[0].url, "http://admin/database-sync/jobs");
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    server_url: "http://peer",
  });
  assert.deepEqual(JSON.parse(calls[1].options.body), { preferred: "local" });
  assert.deepEqual(Object.keys(calls[1].options.headers), ["Content-Type"]);
  assert.ok(!JSON.stringify(calls).includes("token"));
});

test("mesh access errors identify origin, session, privilege and peer issues separately", () => {
  const load = (file) =>
    readFileSync(new URL("../src/" + file, import.meta.url), "utf8")
      .replace(/^import .*;\r?\n/gm, "")
      .replace(/^export /gm, "");
  const text = runInNewContext(load("text/AdminText.jsx") + ";MESH_ACCESS_TEXT");
  const describe = runInNewContext(
    load("pages/admin/meshAccessError.js") + ";meshAccessError",
    { text },
  );
  const origin = describe({status:403,code:"Untrusted request origin"});
  assert.match(origin,/FRACTO_LAB_SYNC_ORIGIN/);
  assert.doesNotMatch(origin,/administrator|login|sign.in/i);
  assert.match(describe({status:401,code:"Authentication required"}),/sign-in/);
  assert.match(describe({status:403,code:"Administrator access required"}),/administrator permission/);
  assert.equal(describe({status:403,code:"sync_peer_unauthorized"}),text.peer);
  assert.equal(describe({status:400,code:"sync_peer_not_configured"}),text.untrusted);
  assert.equal(describe({status:409,code:"mesh_partner_mismatch"}),text.partner);
  assert.equal(describe({status:403}),text.forbidden);
  assert.equal(describe({status:409,code:"mesh_settings_changed"}),null);
});
