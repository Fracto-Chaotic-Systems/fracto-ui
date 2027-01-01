import { mesh_query } from "@fracto/sdk/terrain/Profile.js";
import axios from "axios";

import { service_origin } from "../utils/service_origin.jsx";
import { request_json } from "./BackendUtils.jsx";

const FRACTO_PROD_URL =
  import.meta.env.VITE_FRACTO_PROD_URL || "https://fracto.mikehallstudio.com";

// A module instance belongs to one document, including when a tab is duplicated.
const meshClient = (() => {
  const crypto = globalThis.crypto;
  if (crypto?.randomUUID) return crypto.randomUUID();
  // randomUUID requires a secure context; getRandomValues also works on HTTP LAN UIs.
  if (!crypto?.getRandomValues) return undefined;
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
})();
const meshHeaders = meshClient ? { "X-Fracto-Mesh-Client": meshClient } : {};

export class TilesBackend {
  static get flightSource() {
    return service_origin("tiles");
  }

  static tile = (short_code, options = {}) =>
    request_json(
      `${service_origin("tiles")}/tile?${new URLSearchParams({ short_code })}`,
      options,
    );

  static tile_availability = (short_codes, options = {}) =>
    request_json(
      `${service_origin("tiles")}/tile_availability?${new URLSearchParams({ short_codes: short_codes.join(",") })}`,
      options,
    );

  static mesh_terrain = (params, options = {}) =>
    request_json(
      `${service_origin("tiles")}/mesh_terrain?${new URLSearchParams(params)}`,
      options,
    );

  static mesh_url = (short_code, identity) =>
    `${service_origin("tiles")}/meshes/${encodeURIComponent(short_code)}` +
    mesh_query(identity);
  static mesh_file = async (short_code, options = {}) => {
    const { identity, ...request } = options;
    const response = await fetch(TilesBackend.mesh_url(short_code, identity), {
      credentials: "include",
      ...request,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.arrayBuffer();
  };
  static mesh_inventory = (options = {}) =>
    request_json(`${service_origin("tiles")}/mesh_inventory`, options);

  static mesh_failure_action = (data, signal) =>
    request_json(service_origin("tiles") + "/mesh-work/failures", {
      method: "POST",
      headers: { ...meshHeaders, "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal,
    });
  static mesh_targets = (data, signal) =>
    request_json(service_origin("tiles") + "/mesh-work/targets", {
      method: "POST",
      headers: { ...meshHeaders, "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal,
    });
  static mesh_production = (signal) =>
    request_json(service_origin("tiles") + "/mesh-production", {
      signal,
      headers: meshHeaders,
    });
  static mesh_block = async (path, method, signal, body) => {
    const binary = body instanceof Uint8Array;
    const url = service_origin("tiles") + "/mesh-work/" + path;
    const options = {
      method,
      signal,
      headers: {
        ...meshHeaders,
        "Content-Type": binary
          ? "application/octet-stream"
          : "application/json",
      },
      body: binary ? body : JSON.stringify(body),
    };
    if (!path.endsWith("/sources")) return request_json(url, options);
    const response = await fetch(url, { credentials: "include", ...options });
    if (!response.ok)
      throw Object.assign(Error("Mesh source request failed"), {
        status: response.status,
      });
    return response.arrayBuffer();
  };
  static mesh_work = (path, method, signal, body, work_version, timings) =>
    request_json(
      service_origin("tiles") +
        "/mesh-work/" +
        path +
        (["claim", "automate"].includes(path)
          ? "?wait_ms=20000" +
            (work_version ? `&work_version=${work_version}` : "") +
            (work_version === 3 ? "&pipeline=1" : "")
          : method === "PUT" && work_version === 3 && timings
            ? "?timings=" + encodeURIComponent(timings.map(Math.round).join(","))
            : ""),
      {
        method,
        signal,
        headers: body
          ? { ...meshHeaders, "Content-Type": "application/octet-stream" }
          : meshHeaders,
        body,
      },
    );

  static mesh_heat_map = (params, options = {}) =>
    request_json(
      `${service_origin("tiles")}/mesh_heat_map_buffer?${new URLSearchParams(params)}`,
      options,
    );

  static start_terrain_cache = (bailiwick_id) =>
    request_json(`${service_origin("tiles")}/terrain-cache/jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bailiwick_id }),
    });

  static terrain_cache_job = (id, options = {}) =>
    request_json(
      `${service_origin("tiles")}/terrain-cache/jobs/${encodeURIComponent(id)}`,
      options,
    );

  static start_mesh_transform = (selection, options = {}) =>
    request_json(`${service_origin("tiles")}/mesh-transforms/jobs`, {
      ...options,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(selection),
    });

  static stop_mesh_transform = (id, options = {}) =>
    request_json(
      `${service_origin("tiles")}/terrain-cache/jobs/${encodeURIComponent(id)}/cancel`,
      {
        ...options,
        method: "POST",
      },
    );

  /** Claims the oldest ready Tiles automation job atomically.
   * @returns {Promise<Object>} Response containing the claimed job or null.
   * @calledBy TilesGenerator
   */
  static claim_automation_job = () =>
    request_json(`${service_origin("tiles")}/automation/claim`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ automation_type: "tiles" }),
    });

  /** Updates state, checkpoint, or task data for a claimed Tiles job.
   * @param {number|string} id Automation record id.
   * @param {Object} updates Allowed automation update fields.
   * @returns {Promise<Object>} Update response.
   * @calledBy TilesGenerator
   */
  static update_automation = (id, updates) =>
    request_json(`${service_origin("tiles")}/automation/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });

  /** Fetches Tiles automation jobs oldest-first for automation mode.
   * @returns {Promise<Object>} Response containing the ordered job records.
   * @calledBy TilesGenerator
   */
  static automation_jobs = () =>
    request_json(`${service_origin("tiles")}/automation`);

  /** Creates a Tiles automation job from a completed manager task list.
   * @param {Object} automation Automation record fields and task JSON.
   * @returns {Promise<Object>} Created automation record response.
   * @calledBy TilesGenerator
   */
  static create_automation = (automation) =>
    request_json(`${service_origin("tiles")}/automation`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(automation),
    });

  /** Fetches the newest stored benchmark report for legacy and turbo.
   * @returns {Promise<Object>} Report envelopes keyed by strategy, or null when absent.
   * @calledBy TilesTest
   */
  static benchmark_results = () =>
    request_json(`${service_origin("tiles")}/benchmark_results`);

  /** Fetches current tile-cache counters and recent history.
   * @returns {Promise<Object>} Cache status payload with metric fields and history.
   * @calledBy TilesStatus
   */
  static cache_status = () =>
    request_json(`${service_origin("tiles")}/cache_status`);

  /** Fetches tile coverage for the supplied viewport parameters.
   * @param {Object} params Coverage query parameters.
   * @returns {Promise<Object>} Coverage response from the tile service.
   * @calledBy Coverage
   */
  static tile_coverage = (params) =>
    request_json(
      `${service_origin("tiles")}/tile_coverage?${new URLSearchParams(params)}`,
    );

  /** Builds a canvas-buffer URL for UI requests and terrain worker requests.
   * @param {string} data_endpoint Endpoint name, normally canvas_buffer.
   * @param {Object} params Canvas dimensions and focal-point parameters.
   * @returns {string} Tile-service request URL.
   * @calledBy SimulatorTerrain.load, TilesBackend.canvas_buffer
   */
  static canvas_buffer_url = (data_endpoint, params) =>
    `${service_origin("tiles")}/${data_endpoint}?${new URLSearchParams(params)}`;

  /** Requests numerical canvas data using the same URL as worker-based loading. */
  static canvas_buffer = (data_endpoint, params) =>
    request_json(TilesBackend.canvas_buffer_url(data_endpoint, params));

  /** Fetches a heat-map buffer for a rendered frame.
   * @param {Object} frame_settings Frame dimensions, focal point, and scope.
   * @returns {Promise<Object|Error>} Heat-map response or an error value.
   * @calledBy FractoTileCoverage
   */
  static get_heat_map = async (frame_settings) => {
    const all_params = [
      `width_px=${frame_settings.width_px}`,
      `focal_point_x=${frame_settings.focal_point.x}`,
      `focal_point_y=${frame_settings.focal_point.y}`,
      `scope=${frame_settings.scope}`,
      `aspect_ratio=${1}`,
    ].join("&");
    const origin = service_origin("tiles");
    const url = `${origin}/heat_map_buffer?${all_params}`;
    try {
      return await fetch(url, { credentials: "include" }).then((res) =>
        res.json(),
      );
    } catch (error) {
      console.error(`error fetching ${url}`, error.message);
      return error;
    }
  };

  /** Uploads generated tile points to the configured cloud tile endpoint.
   * @param {string} short_code Tile shortcode.
   * @param {Object} tile_points Point payload.
   * @param {string} dir Remote tile classification directory.
   * @returns {void} Starts the Axios request and logs synchronous errors.
   * @calledBy GeneratorInterface
   * @note This is a remote write and intentionally does not use the local tile service.
   */
  static upload_points = (short_code, tile_points, dir) => {
    const url = `${FRACTO_PROD_URL}/new_tile.php?short_code=${short_code}&dir=${dir}`;
    try {
      axios.post(url, tile_points);
    } catch (e) {
      console.log("upload_points error", e);
    }
  };
}

export default TilesBackend;
