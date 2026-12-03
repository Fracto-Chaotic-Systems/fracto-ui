import {
  normalize_server_url,
  is_health_contract_v1,
} from "./AdminServersUtils.js";

export const normalize_transfer_url = (value) =>
  normalize_server_url(value)?.replace(/\/+$/, "") || "";
const FRESH_MS = 15000;
const identity = (health) =>
  typeof health?.startup_id === "string" && health.startup_id.trim()
    ? health.startup_id
    : null;
const healthy = (health) =>
  is_health_contract_v1(health) && ["ready", "healthy"].includes(health.status);

/** Trust comes from the feature allowlist; public health only narrows that list. */
export function healthy_transfer_peers(
  peers,
  source_url,
  snapshot,
  now = Date.now(),
) {
  if (
    !snapshot ||
    !Number.isFinite(snapshot.checked_at) ||
    now < snapshot.checked_at ||
    now - snapshot.checked_at > FRESH_MS ||
    !identity(snapshot.local)
  )
    return [];
  const source = normalize_transfer_url(source_url),
    local_id = identity(snapshot.local);
  return peers.filter((url) => {
    const remote = snapshot.remote?.[url];
    return (
      url !== source &&
      healthy(remote) &&
      identity(remote) &&
      identity(remote) !== local_id
    );
  });
}

/** One bounded health round shared by both transfer selectors. No peer secrets. */
export class TransferPeerHealth {
  constructor({
    read_local,
    read_remote,
    on_change,
    now = Date.now,
    set_timer = setInterval,
    clear_timer = clearInterval,
  }) {
    Object.assign(this, {
      read_local,
      read_remote,
      on_change,
      now,
      set_timer,
      clear_timer,
    });
    this.urls = [];
    this.value = null;
  }
  start() {
    this.active = true;
    void this.refresh();
    this.timer = this.set_timer(() => {
      this.on_change(this.value);
      void this.refresh();
    }, 5000);
  }
  stop() {
    this.active = false;
    this.clear_timer(this.timer);
  }
  set_peers(urls) {
    const next = [
      ...new Set(urls.map(normalize_transfer_url).filter(Boolean)),
    ].sort();
    if (JSON.stringify(next) === JSON.stringify(this.urls)) return;
    this.urls = next;
    if (this.pending) this.again = true;
    else void this.refresh();
  }
  refresh() {
    if (!this.active) return Promise.resolve();
    if (this.pending) return this.pending;
    const urls = [...this.urls];
    const checked_at = this.now();
    this.pending = (async () => {
      const results = await Promise.allSettled([
        Promise.resolve().then(() => this.read_local()),
        ...urls.map((url) =>
          Promise.resolve().then(() => this.read_remote(url)),
        ),
      ]);
      if (!this.active) return;
      this.value = {
        checked_at,
        local: results[0].status === "fulfilled" ? results[0].value : null,
        remote: Object.fromEntries(
          urls.map((url, index) => [
            url,
            results[index + 1].status === "fulfilled"
              ? results[index + 1].value
              : null,
          ]),
        ),
      };
      this.on_change(this.value);
    })().finally(() => {
      this.pending = null;
      if (this.again && this.active) {
        this.again = false;
        void this.refresh();
      }
    });
    return this.pending;
  }
}
