import { mesh_query } from "@fracto/sdk/terrain/Profile.js";
// The local development service can still be on v1. Limit alternate
// origins to the two lab replicas and the loopback development sample.
export function development_flight_source(location) {
  return (
    location.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) &&
    location.port === "3106"
  );
}
export function lab_flight_reader(host, request = fetch) {
  if (!["98", "182", "sample"].includes(host))
    throw Error("Unknown flight origin");
  const sample = host === "sample";
  const origin = sample
    ? "http://127.0.0.1:3194"
    : "http://10.0.0." + host + ":3000";
  async function read(path, { signal } = {}) {
    const response = await request(origin + "/api/tiles/" + path, {
      method: "GET",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal,
    });
    if (!response.ok) throw Error("Flight read failed: " + response.status);
    return response;
  }
  return {
    bypass_storage: sample,
    mesh_inventory: async (options) =>
      (await read("mesh_inventory", options)).json(),
    mesh_terrain: async (params, options) =>
      (
        await read("mesh_terrain?" + new URLSearchParams(params), options)
      ).json(),
    async mesh_file(code, options) {
      if (!/^[01][0-3]{2,9}$/.test(code)) throw Error("Invalid flight code");
      return (
        await read("meshes/" + code + mesh_query(options?.identity), options)
      ).arrayBuffer();
    },
  };
}
