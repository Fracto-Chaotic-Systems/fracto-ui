import test from "node:test";
import assert from "node:assert/strict";
import {
  TransferPeerHealth,
  healthy_transfer_peers,
  normalize_transfer_url,
} from "../src/pages/admin/TransferPeerHealth.js";

const health = (startup_id, status = "ready") => ({
  contract_version: 1,
  startup_id,
  status,
  services: {},
});
test("destinations require fresh healthy identities and exclude the current server through every alias", () => {
  const peers = [
    "http://dev",
    "http://dev-ip",
    "https://ec2",
    "http://starting",
    "http://failed",
    "http://unknown",
  ];
  const snapshot = {
    checked_at: 1000,
    local: health("local"),
    remote: {
      "http://dev": health("local"),
      "http://dev-ip": health("local"),
      "https://ec2": health("other"),
      "http://starting": health("starting", "starting"),
      "http://failed": null,
      "http://unknown": { contract_version: 1, status: "ready", services: {} },
    },
  };
  assert.deepEqual(
    healthy_transfer_peers(peers, "http://dev/", snapshot, 1000),
    ["https://ec2"],
  );
  assert.deepEqual(
    healthy_transfer_peers(peers, "http://dev/", snapshot, 16001),
    [],
  );
  assert.deepEqual(
    healthy_transfer_peers(
      peers,
      "http://dev/",
      { ...snapshot, local: null },
      1000,
    ),
    [],
  );
  assert.equal(
    normalize_transfer_url("HTTPS://EXAMPLE.COM:443/"),
    "https://example.com",
  );
  assert.equal(normalize_transfer_url("http://user:secret@example.com"), "");
});
test("shared health rounds remove failed and degraded peers and ignore responses after stop", async () => {
  let timer,
    now = 1000,
    status = "ready",
    fail = false,
    local_fail = false,
    reads = 0;
  const changes = [];
  const poller = new TransferPeerHealth({
    now: () => now,
    set_timer: (callback) => {
      timer = callback;
      return 1;
    },
    clear_timer: () => {},
    read_local: () => {
      if (local_fail) throw Error("offline");
      return health("local");
    },
    read_remote: async () => {
      reads++;
      if (fail) throw Error("offline");
      return health("remote", status);
    },
    on_change: (value) => changes.push(value),
  });
  poller.set_peers(["https://peer/", "https://peer"]);
  poller.start();
  await poller.refresh();
  assert.equal(reads, 1);
  assert.deepEqual(
    healthy_transfer_peers(["https://peer"], "http://dev", poller.value, now),
    ["https://peer"],
  );
  status = "degraded";
  await poller.refresh();
  assert.deepEqual(
    healthy_transfer_peers(["https://peer"], "http://dev", poller.value, now),
    [],
  );
  status = "healthy";
  await poller.refresh();
  assert.equal(
    healthy_transfer_peers(["https://peer"], "http://dev", poller.value, now)
      .length,
    1,
  );
  fail = true;
  await poller.refresh();
  assert.deepEqual(
    healthy_transfer_peers(["https://peer"], "http://dev", poller.value, now),
    [],
  );
  fail = false;
  local_fail = true;
  await poller.refresh();
  assert.equal(poller.value.local, null);
  local_fail = false;
  await poller.refresh();
  now += 16000;
  timer();
  assert.deepEqual(
    healthy_transfer_peers(["https://peer"], "http://dev", changes.at(-1), now),
    [],
  );
  poller.stop();
  await Promise.resolve();
  await Promise.resolve();
  const count = changes.length;
  await poller.refresh();
  assert.equal(changes.length, count);
});
