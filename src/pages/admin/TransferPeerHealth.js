import {
  normalize_server_url,
  is_health_contract_v1,
} from "./AdminServersUtils.js";

export const normalize_transfer_url = (value) =>
  normalize_server_url(value)?.replace(/\/+$/, "") || "";
const identity = (health) =>
  typeof health?.startup_id === "string" && health.startup_id.trim()
    ? health.startup_id
    : null;

/** Narrow trusted peers with the Servers page's existing observations; never fetch. */
export function healthy_transfer_peers(
  peers,
  source_url,
  local_health,
  remote_health = {},
) {
  const local_id = identity(local_health);
  if (!local_id) return [];
  const source = normalize_transfer_url(source_url);
  const known = new Map(
    Object.entries(remote_health || {}).map(([url, observation]) => [
      normalize_transfer_url(url),
      observation,
    ]),
  );
  return peers.filter((url) => {
    const observation = known.get(normalize_transfer_url(url)),
      health = observation?.health;
    return (
      normalize_transfer_url(url) !== source &&
      !observation?.error &&
      is_health_contract_v1(health) &&
      ["ready", "healthy"].includes(health.status) &&
      identity(health) &&
      identity(health) !== local_id
    );
  });
}
