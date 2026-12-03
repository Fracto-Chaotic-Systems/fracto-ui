import test from "node:test";
import assert from "node:assert/strict";
import {
  healthy_transfer_peers,
  normalize_transfer_url,
} from "../src/pages/admin/TransferPeerHealth.js";

const health = (startup_id, status = "ready") => ({
  contract_version: 1,
  startup_id,
  status,
  services: {},
});
const observed = (startup_id, status = "ready", error = null) => ({
  health: health(startup_id, status),
  error,
});

test("selectors intersect trusted peers with the page's known healthy server observations and exclude self aliases", () => {
  const peers = [
    "http://dev",
    "http://dev-ip",
    "https://ec2",
    "http://starting",
    "http://failed",
    "http://unknown",
  ];
  const remote = {
    "http://dev/": observed("local"),
    "http://dev-ip/": observed("local"),
    "https://ec2/": observed("other"),
    "http://starting/": observed("starting", "starting"),
    "http://failed/": observed("failed", "ready", "offline"),
    "https://healthy-but-untrusted/": observed("untrusted"),
  };
  const before = structuredClone(remote);
  assert.deepEqual(
    healthy_transfer_peers(peers, "http://dev/", health("local"), remote),
    ["https://ec2"],
  );
  assert.deepEqual(remote, before);
  assert.deepEqual(
    healthy_transfer_peers(peers, "http://dev/", null, remote),
    [],
  );
  assert.deepEqual(
    healthy_transfer_peers(peers, "http://dev/", health("local"), {}),
    [],
  );
  assert.equal(
    normalize_transfer_url("HTTPS://EXAMPLE.COM:443/"),
    "https://example.com",
  );
  assert.equal(normalize_transfer_url("http://user:secret@example.com"), "");
});

test("the next page health result directly updates available destinations without a second poller or freshness cache", () => {
  const peer = "https://peer";
  const available = (observation) =>
    healthy_transfer_peers([peer], "http://dev", health("local"), {
      [peer + "/"]: observation,
    });
  assert.deepEqual(available(observed("remote")), [peer]);
  assert.deepEqual(available(observed("remote", "degraded")), []);
  assert.deepEqual(available({ health: null, error: "unreachable" }), []);
  assert.deepEqual(available(observed("remote", "healthy")), [peer]);
  assert.deepEqual(
    available({
      health: { contract_version: 1, status: "ready", services: {} },
    }),
    [],
  );
});
