const health_endpoints = (base) => {
  const url = new URL(base);
  if (["3006", "3106"].includes(url.port)) {
    url.port = url.port === "3006" ? "3001" : "3101";
    return [`${url.origin}/healthz`];
  }
  if (["3001", "3101"].includes(url.port) || /\/api\/main$/.test(url.pathname))
    return [`${base}/healthz`];
  return [`${base}/api/main/healthz`, `${base}/healthz`];
};

/** Probe service health, not the UI's HTML fallback; cache custom-port discovery. */
export const create_remote_health_reader = (request) => {
  const resolved_endpoints = new Map();
  return async (server_url) => {
    const base = server_url.replace(/\/+$/, "");
    const endpoints = [
      ...new Set(
        [resolved_endpoints.get(base), ...health_endpoints(base)].filter(
          Boolean,
        ),
      ),
    ];
    let failure;
    for (const endpoint of endpoints) {
      try {
        const health = await request(endpoint, {
          credentials: "omit",
          signal: AbortSignal.timeout(4000),
        });
        if (
          health?.contract_version !== 1 ||
          !health.services ||
          typeof health.services !== "object" ||
          Array.isArray(health.services)
        )
          throw new Error("Unsupported server health contract");
        resolved_endpoints.set(base, endpoint);
        return health;
      } catch (error) {
        failure = error;
      }
    }
    resolved_endpoints.delete(base);
    throw failure;
  };
};
