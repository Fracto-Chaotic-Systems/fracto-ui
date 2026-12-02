import { service_origin } from "../utils/service_origin.jsx";
import { request_json } from "./BackendUtils.jsx";
import { stream_chat } from "@fracto/sdk/chat/ChatClient.js";

export class AdminBackend {
  static asset_file_transfer_peers = (signal) =>
    request_json(`${service_origin("admin")}/asset-file-transfer/peers`, {
      signal,
    });
  static asset_file_transfer_preview = (peer, signal) =>
    request_json(`${service_origin("admin")}/asset-file-transfer/jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ protocol_version: 1, peer }),
      signal,
    });
  static asset_file_transfer_job = (id, signal) =>
    request_json(
      `${service_origin("admin")}/asset-file-transfer/jobs/${encodeURIComponent(id)}`,
      { signal },
    );
  static asset_file_transfer_apply = (id, plan_sha256, signal) =>
    request_json(
      `${service_origin("admin")}/asset-file-transfer/jobs/${encodeURIComponent(id)}/apply`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ protocol_version: 1, plan_sha256 }),
        signal,
      },
    );
  static asset_file_transfer_cancel = (id, signal) =>
    request_json(
      `${service_origin("admin")}/asset-file-transfer/jobs/${encodeURIComponent(id)}/cancel`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ protocol_version: 1 }),
        signal,
      },
    );
  static table_transfer = (action, body) =>
    request_json(
      `${service_origin("admin")}/table-transfer/${action}`,
      body === undefined
        ? {}
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          },
    );
  static instrument_transfer_peers = (signal) =>
    request_json(`${service_origin("admin")}/instrument-transfer/peers`, {
      signal,
    });
  static instrument_transfer_preview = (peer, signal) =>
    request_json(`${service_origin("admin")}/instrument-transfer/jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ protocol_version: 1, peer }),
      signal,
    });
  static instrument_transfer_job = (id, signal) =>
    request_json(
      `${service_origin("admin")}/instrument-transfer/jobs/${encodeURIComponent(id)}`,
      { signal },
    );
  static instrument_transfer_apply = (id, plan_sha256, signal) =>
    request_json(
      `${service_origin("admin")}/instrument-transfer/jobs/${encodeURIComponent(id)}/apply`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ protocol_version: 1, plan_sha256 }),
        signal,
      },
    );
  static instrument_transfer_cancel = (id, signal) =>
    request_json(
      `${service_origin("admin")}/instrument-transfer/jobs/${encodeURIComponent(id)}/cancel`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ protocol_version: 1 }),
        signal,
      },
    );
  static mesh_sync_peers = () =>
    request_json(`${service_origin("admin")}/mesh-sync/peers`);
  static mesh_sync_preview = (server_url) =>
    request_json(`${service_origin("admin")}/mesh-sync/jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ server_url }),
    });
  static mesh_sync_job = (id) =>
    request_json(
      `${service_origin("admin")}/mesh-sync/jobs/${encodeURIComponent(id)}`,
    );
  static mesh_sync_apply = (id, preferred) =>
    request_json(
      `${service_origin("admin")}/mesh-sync/jobs/${encodeURIComponent(id)}/apply`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(preferred ? { preferred } : {}),
      },
    );
  static database_sync_peers = () =>
    request_json(`${service_origin("admin")}/database-sync/peers`);
  static database_sync_preview = (server_url) =>
    request_json(`${service_origin("admin")}/database-sync/jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ server_url }),
    });
  static database_sync_job = (id) =>
    request_json(
      `${service_origin("admin")}/database-sync/jobs/${encodeURIComponent(id)}`,
    );
  static database_sync_apply = (id, preferred) =>
    request_json(
      `${service_origin("admin")}/database-sync/jobs/${encodeURIComponent(id)}/apply`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(preferred ? { preferred } : {}),
      },
    );
  static chat_stream = (messages, signal, mode = "chat") =>
    stream_chat(
      `${service_origin("admin")}/chat`,
      messages,
      signal,
      undefined,
      mode,
    );
  /** Sends bounded text history through the administrator-authorized bridge. */
  static chat = (messages, signal, mode = "chat") =>
    request_json(`${service_origin("admin")}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        contract_version: 1,
        messages,
        ...(mode === "chat" ? {} : { mode }),
      }),
      signal,
    });

  /** Fetches recent commits from all allowlisted Fracto repositories.
   * @param {number} limit Maximum number of aggregate commits to return.
   * @returns {Promise<{commits: Array, tag_events: Array, tag_records: Array}>}
   *   Date-descending commit summaries plus normalized tag events and their
   *   raw repository-level records.
   * @calledBy AdminCommits componentDidMount.
   */
  static commits = (limit = 100) =>
    request_json(
      `${service_origin("admin")}/commits?limit=${encodeURIComponent(limit)}`,
      {
        credentials: "include",
      },
    );

  /** Fetches the build/version report for one service.
   * @param {string} service_name Service identifier passed to the admin server.
   * @returns {Promise<Object>} Response keyed by service name.
   * @calledBy AdminCommits (reserved for the commit detail view)
   */
  static version = (service_name) =>
    request_json(
      `${service_origin("admin")}/version?service_name=${encodeURIComponent(service_name)}`,
      { credentials: "include" },
    );

  /** Fetches the allowlisted social communication documents.
   * @returns {Promise<{documents: Array}>} Root social Markdown documents.
   * @calledBy AdminSocial componentDidMount.
   */
  static social = (force_refresh = false) =>
    request_json(
      `${service_origin("admin")}/social${force_refresh ? "?refresh=true" : ""}`,
      { credentials: "include" },
    );

  /** Lists repositories and tracked Markdown paths for the admin Reference page. */
  static reference_tree = () =>
    request_json(`${service_origin("admin")}/reference/tree`, {
      credentials: "include",
    });

  /** Loads one tracked Markdown document from the admin Reference page. */
  static reference_document = (repository, path) =>
    request_json(
      `${service_origin("admin")}/reference/document?${new URLSearchParams({ repository, path })}`,
      { credentials: "include" },
    );

  /** Lists user allowlist records for the administrator workflow. */
  static users = () =>
    request_json(`${service_origin("admin")}/users`, {
      credentials: "include",
    });

  /** Enables or disables one user allowlist record. */
  static update_user = (id, enabled) =>
    request_json(`${service_origin("admin")}/users/${encodeURIComponent(id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ enabled }),
    });

  /** Loads recent authentication audit events. */
  static login_events = (limit = 100) =>
    request_json(
      `${service_origin("admin")}/login_events?limit=${encodeURIComponent(limit)}`,
      { credentials: "include" },
    );
}

export default AdminBackend;
