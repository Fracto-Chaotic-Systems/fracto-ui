const ADMIN_FOLDER = "admin";
const instrument_transfer_copy = {
  title: "Instrument export",
  note: "Copy this server’s instrument library to the selected server. Preview first to review the files and space required.",
  source: "From this server",
  destination: "To selected server",
  setup:
    "Configure this connection as a trusted transfer peer on both servers. Connection checks update automatically with the server list.",
  loading: "Checking connection…",
  configured: "Connection ready for preview.",
  preview: "Preview instrument export",
  preview_again: "Preview again",
  apply: "Export instruments to this server",
  apply_source: "Export and make destination match source",
  replacement_files: "Differing files to replace",
  cancel: "Cancel export",
  cancelling: "Requesting cancellation…",
  cancel_requested:
    "Cancellation requested. Waiting for the server’s final status.",
  detached:
    "Leaving this page keeps a running export active. Return to this connection to check its progress.",
  recovering:
    "Checking the server’s status. The last request may already have been accepted.",
  working: "Working…",
  preview_summary: "Export preview",
  files_total: "Files in package",
  matching_files: "Already available or verified",
  missing_files: "Missing files",
  transfer_bytes: "Bytes to transfer",
  conflicts: "Conflicting files",
  free_space: "Destination free space",
  required_space: "Required free space",
  preview_note:
    "Matching files are reused. When both servers support repair, export replaces differing package files and the catalog with verified source bytes, retaining backups. Unrelated destination files are retained. Older servers may require an update before repair.",
  checked: "Checked {count} files",
  checked_total: "Checked {count} of {total} files",
  verified: "Verified {count} of {total} files",
  bytes_progress: "Transferred {count} of {total}",
  complete:
    "Export complete. The destination library has been published and verified.",
  partial:
    "The export did not complete. Verified files may already be retained. Preview again to reuse them and review the remaining work.",
  staged:
    "Files are staged but have not been published. Update both servers, then preview again.",
  receipt: "Verified export receipt",
  completed_at: "Completed",
  catalog: "Catalog checksum",
  manifest: "Package checksum",
  receipt_files: "Verified files",
  receipt_bytes: "Verified bytes",
  unavailable: "Unavailable",
  unit_bytes: "bytes",
  unit_kib: "KiB",
  unit_mib: "MiB",
  unit_gib: "GiB",
  unit_tib: "TiB",
  state_previewing: "Checking instrument files…",
  state_ready: "Preview ready for review.",
  state_blocked: "Export is blocked.",
  state_failed: "Export failed.",
  state_partial: "Export is incomplete.",
  state_cancelled: "Export cancelled.",
  state_expired: "This preview expired. Preview again before exporting.",
  state_transferring: "Exporting instrument files…",
  state_validating: "Validating instrument files…",
  state_staged: "Files staged. Publication is still required.",
  state_publishing: "Publishing the destination library…",
  state_verifying: "Verifying the published library…",
  state_completed: "Export verified.",
  phase_capabilities: "Checking server compatibility…",
  phase_source_inventory: "Checking source files…",
  phase_destination_inventory: "Checking destination files and space…",
  phase_source_reservation: "Rechecking the source…",
  phase_destination_reservation: "Rechecking the destination…",
  phase_sending_files: "Exporting instrument files…",
  phase_verifying_staged_files: "Verifying received files…",
  phase_publishing_library:
    "Validating and publishing the destination library…",
  error_upgrade_required:
    "Instrument export requires a server update. Install matching transfer and publication support on both servers, then preview again.",
  error_catalog_conflict:
    "The destination has a different instrument catalog. Update both servers to support replacing it from the source, then preview again.",
  error_file_conflict:
    "Some destination files differ from the source. Update both servers to support source replacement, then preview again.",
  error_snapshot_changed:
    "Instrument files changed after the preview. Preview again before exporting.",
  error_insufficient_space:
    "The destination has insufficient free space. Free space there, then preview again.",
  error_storage_not_ready:
    "The destination instrument storage is not ready. Check its persistent storage configuration and access, then preview again.",
  error_source_incomplete:
    "The source library is missing required files or failed validation. Repair the source library before exporting.",
  error_unauthorized:
    "Access was denied. Check administrator access and the trusted peer connection on both servers.",
  error_login:
    "Administrator access is required. In an anonymous lab, an administrator can enable the existing sync access option for the configured UI address.",
  error_origin:
    "This page’s address does not match the server’s configured UI address. Open the configured address before exporting.",
  error_configuration:
    "The trusted peer configuration is invalid. Correct the server connection settings; checks retry automatically as the server list updates.",
  error_busy:
    "Another instrument operation is active. Wait for it to finish, then preview again.",
  error_missing:
    "This job is no longer available, usually after a restart. Preview again; verified files are reused.",
  error_expired:
    "The preview or transfer session expired. Preview again before exporting.",
  error_checksum_mismatch:
    "A file failed checksum verification. Preview again and retry; verified files are reused.",
  error_validation_failed:
    "Instrument validation failed. Check the library and server logs, then preview again.",
  error_verification_failed:
    "Publication could not be confirmed. Preview again to check the destination before retrying.",
  error_peer_unavailable:
    "The selected server could not be reached. Check the connection and retry the preview.",
  error_timeout:
    "The server operation timed out. Preview again to check retained files before retrying.",
  error_interrupted:
    "The operation was interrupted. Preview again; verified files are reused.",
  error_limit_exceeded:
    "This export exceeds the server’s supported limits. Update or review the library before retrying.",
  error_invalid_state:
    "The job is no longer ready for this action. Preview again.",
  error_invalid_request:
    "The server could not accept this export request. Update both servers, then preview again.",
  error_invalid_manifest:
    "The instrument package is not compatible. Update both servers and validate the source library.",
  error_invalid_path:
    "Instrument storage contains an unsafe or unsupported file path. Repair storage before exporting.",
  error_default:
    "Unable to complete the request. Check the server connection and try again.",
};
export const INSTRUMENT_TRANSFER_TEXT = Object.fromEntries(
  Object.keys(instrument_transfer_copy).map((key) => [
    key,
    `${ADMIN_FOLDER}/instrument_transfer_${key}`,
  ]),
);
const SYNC_PEER_CONFIGURATION_ERROR =
  "FRACTO_DATABASE_SYNC_PEERS must be a JSON object mapping server URLs to endpoint and token entries. Setting it to true does not configure a peer. Correct the setting and recreate the server container to load the new environment.";
const SYNC_JOB_MISSING_ERROR =
  "This preview is no longer available, usually because the admin service restarted or the preview expired. Run a fresh preview before syncing.";
const SYNC_PEER_AUTHORIZATION_ERROR =
  "The selected server rejected this server’s sync token. Configure the same pair-specific token in FRACTO_DATABASE_SYNC_PEERS on both servers, then recreate the affected containers to load it.";
const SYNC_ORIGIN_ERROR =
  "This page’s address is not configured for synchronization. Check the exact protocol, hostname and port in FRACTO_UI_ORIGIN or, for lab sync, FRACTO_LAB_SYNC_ORIGIN. Recreate the container after changes.";
export const MESH_ACCESS_TEXT = {
  origin: SYNC_ORIGIN_ERROR,
  login: "This server requested sign-in. For login-free lab access, check FRACTO_ADMIN_SYNC_LAB_BYPASS, FRACTO_AUTH_MODE and FRACTO_AUTH_REQUIRED.",
  admin: "This account does not have administrator permission.",
  forbidden: "The server refused this request. Check the server access policy.",
  peer: SYNC_PEER_AUTHORIZATION_ERROR,
  configuration: SYNC_PEER_CONFIGURATION_ERROR,
  untrusted: "This server is not configured as a trusted replication peer.",
  partner: "A server is assigned to another mesh partner. Review the current level assignment before changing partners.",
};
export const LOCAL_SERVER_TRANSFER_TEXT = {
  title: "Mesh and instrument transfers",
  note: "Destinations use the healthy servers already shown in this page’s server list, limited to trusted connections for each feature. This server and its aliases are excluded.",
  mesh_target: "Mesh synchronization destination",
  instrument_target: "Instrument export destination",
  choose: "Choose a server",
  choose_note: "Choose a server to open the preview and transfer controls.",
  loading: "Loading configured connections…",
  empty:
    "No healthy trusted destinations are listed. Add the server to this page and configure its trusted connection.",
  error:
    "Could not load trusted connections. The next server-list update will retry automatically.",
};

export const MESH_SYNC_TEXT = {
  files_per_second: "mesh files/second",
  cancel: "Stop mesh sync",
  cancelling: "Stopping…",
  cancelled:
    "Mesh sync stopped. Completed transfers and validation receipts are retained. Preview again to continue.",
  title: "Mesh file synchronization",
  conflict_preview: "Showing conflict examples:",
  note: "Both servers must support the Mesh v3 protocol and use the same numerical source generation and mesh build profile. Preview compares inventory records. During sync, each server checks files against source tiles or reuses a matching validation receipt.",
  unverified: "Files awaiting source validation",
  validation_deferred:
    "These checks run only as files are copied. Preview counts are estimates until validation finishes.",
  failed_during: "Failed during:",
  setup:
    "Configure this server as a trusted sync peer on both servers to share meshes.",
  preview: "Preview mesh sync",
  sync: "Sync mesh files",
  working: "Working…",
  conflict_note:
    "These tile codes have different mesh files. Choose a preferred source for all conflicts. Sync stops if a transfer would overwrite a different ready mesh.",
  choose: "Choose mesh conflict preference",
  local: "Keep this server’s conflicting meshes",
  remote: "Keep selected server’s conflicting meshes",
  conflict: "conflicts",
  table: "Mesh level",
  local_rows: "This server",
  remote_rows: "Selected server",
  merged_rows: "Shared meshes",
  local_key: "This server’s checksum",
  remote_key: "Selected server’s checksum",
  changed: "Comparison",
  locking:
    "Mesh generation must be idle on both servers. It is blocked while sync holds each mesh store. Changes since this preview require a fresh preview.",
  complete:
    "Mesh sync complete. Both servers have matching ready-file inventories. Transferred files were validated before publication.",
  partial:
    "Some mesh files may already have been shared. Preview again and retry; files whose checksums already match will be skipped.",
  files: "files",
  bytes: "mesh bytes",
  skipped: "Unusable source files excluded from sharing:",
  recovered: "Mesh files recovered during synchronization:",
  trusted: "Mesh validation receipts reused",
  verified: "Meshes checked against numerical source tiles",
  inventory_scanning_local: "Scanning this server’s file metadata",
  inventory_scanning_remote: "Scanning selected server’s file metadata",
  inventory_catalog_local: "Reading this server’s mesh inventory",
  inventory_catalog_remote: "Reading selected server’s mesh inventory",
  inventory_validating_local:
    "Validating this server’s meshes against source tiles",
  inventory_validating_remote:
    "Validating selected server’s meshes against source tiles",
  errors: {
    sync_peer_unauthorized: SYNC_PEER_AUTHORIZATION_ERROR,
    invalid_sync_peer_configuration: SYNC_PEER_CONFIGURATION_ERROR,
    "HTTP 401":
      "An administrator login is required. For an isolated anonymous lab, enable FRACTO_ADMIN_SYNC_LAB_BYPASS with the exact UI origin on that server.",
    "Untrusted request origin":
      SYNC_ORIGIN_ERROR,
    mesh_source_mismatch:
      "Mesh source generations or build profiles differ. Configure matching numerical-source generations and mesh build profiles on both servers.",
    mesh_source_unavailable:
      "A numerical source tile could not be read for validation. Restore source access, then preview and retry.",
    mesh_tile_source_mismatch:
      "A mesh does not match the destination’s numerical tile. Rebuild it from the correct source before sharing.",
    mesh_content_mismatch:
      "A mesh’s geometry does not match its numerical source and build profile. Rebuild the mesh before sharing.",
    mesh_profile_mismatch:
      "A mesh was built with a different profile. Rebuild it before sharing.",
    mesh_jobs_active:
      "Mesh generation or another mesh sync is active. Wait for it to finish on both servers before previewing.",
    mesh_sync_busy: "Another mesh sync is in progress. Wait for it to finish.",
    mesh_session_busy:
      "The mesh store is still completing an operation. Wait for it to finish, then preview again.",
    mesh_connection_failed:
      "The connection to a mesh service was interrupted after retries. Check both servers are running and reachable, then preview again. Completed transfers and receipts are retained.",
    mesh_request_timeout:
      "A mesh service did not respond before the request deadline after retries. Check connectivity and source-tile access, then preview again.",
    mesh_verification_failed:
      "The final mesh inventory checksums did not match. Completed copies are retained; preview again to repair remaining differences.",
    mesh_sync_failed:
      "Mesh synchronization failed. The last operation is shown below. Check the admin and tiles service logs, then preview again; completed copies and receipts are retained.",
    mesh_snapshot_changed:
      "Mesh files changed after the preview. Preview again before syncing.",
    mesh_checksum_mismatch:
      "A transferred mesh failed checksum validation. Preview again and retry.",
    mesh_internal_token_missing:
      "Configure the private internal service token so the admin service can contact its local mesh store.",
    mesh_session_expired:
      "The mesh store session expired or its service restarted. Preview again and retry.",
    mesh_inventory_timeout:
      "Mesh inventory verification took over an hour. Let the current scan finish, then preview again; completed file checks are retained.",
    mesh_invalid_response:
      "A mesh service returned an unexpected response. Check the proxy routes and matching mesh-sync code on both servers.",
    mesh_sync_storage_failed:
      "The tiles service could not verify its mesh storage. Check its mesh volume and service logs, then preview again.",
    mesh_plan_storage_failed:
      "The synchronization plan could not be stored on disk. Check free space in the admin service’s temporary storage and preview again.",
    mesh_sync_cancelled:
      "Mesh synchronization was stopped. Completed transfers are retained.",
    mesh_catalog_incompatible:
      "The mesh inventory is incompatible with the Mesh v3 protocol. Check that the admin and tiles services on both servers support Mesh v3.",
    mesh_catalog_limit:
      "This mesh inventory exceeds the supported catalog size. No successful sync was reported.",
    mesh_transfer_limit:
      "The mesh catalog or file transfer exceeds the supported size. No files were silently skipped.",
    mesh_file_limit:
      "A mesh exceeds the supported transfer size. No file was silently skipped.",
    unsafe_mesh_path:
      "A mesh destination is not a regular file or directory. Repair the mesh store path before retrying.",
    sync_peer_not_configured:
      "This server is not configured as a trusted sync peer.",
    sync_plan_expired: "The mesh preview expired. Run a fresh preview.",
    sync_job_not_found: SYNC_JOB_MISSING_ERROR,
    default:
      "Unable to share meshes. Check peer connectivity, mesh storage, and the sync configuration, then preview again.",
  },
};
export const DATABASE_SYNC_TEXT = {
  conflict_preview: "Showing conflict examples:",
  title: "Database synchronization",
  note: "Merge this server’s database with the selected server. Tables and migration checksums must match. The tiles and automation tables stay local.",
  setup:
    "This server is not configured as a trusted synchronization peer. Configure the peer connection on both servers to enable sync.",
  preview: "Preview sync",
  sync: "Sync both servers",
  working: "Working…",
  conflict_note:
    "Conflicting rows have the same primary or unique key but different data. Choose which server’s rows to keep for all conflicts; rows unique to either server are retained.",
  choose: "Choose conflict preference",
  local: "Keep this server’s conflicting rows",
  remote: "Keep selected server’s conflicting rows",
  conflict: "conflicts",
  table: "Table",
  local_rows: "This server",
  remote_rows: "Selected server",
  merged_rows: "Merged rows (this server preferred)",
  local_key: "This server’s key",
  remote_key: "Selected server’s key",
  changed: "Different columns",
  locking:
    "Sync temporarily blocks writes to the included tables on both servers. Pause job runs before applying. Data changes after this preview require a fresh preview.",
  complete:
    "Synchronization complete. Both servers have matching data in every included table.",
  partial:
    "Synchronization did not complete on both servers. One server may already contain the merge. Preview again and retry to bring them together.",
  errors: {
    sync_peer_unauthorized: SYNC_PEER_AUTHORIZATION_ERROR,
    invalid_sync_peer_configuration: SYNC_PEER_CONFIGURATION_ERROR,
    "HTTP 401":
      "An administrator login is required. For an isolated anonymous lab, enable FRACTO_ADMIN_SYNC_LAB_BYPASS with the exact UI origin on that server.",
    "Untrusted request origin":
      SYNC_ORIGIN_ERROR,
    migration_version_mismatch:
      "The servers have different migration versions or checksums. Install identical migrations on both before syncing.",
    sync_protocol_mismatch:
      "The servers use different database sync protocol versions. Update the sync code on both servers before previewing.",
    table_definitions_mismatch:
      "The installed tables or their definitions differ. Install and migrate matching tables on both servers first.",
    migrations_not_installed:
      "The migration history is missing. Install and migrate both databases first.",
    sync_snapshot_changed:
      "Data changed after the preview. Run a fresh preview before syncing.",
    prepared_data_mismatch:
      "The prepared database did not exactly preserve the snapshot. Synchronization stopped before committing; check the database sync code on both servers.",
    sync_json_precision_unsupported:
      "A JSON number could not be transferred exactly. Synchronization stopped before committing; update the database sync code on both servers.",
    sync_verification_failed:
      "The servers did not return matching data after committing. Preview again to inspect and reconcile the remaining differences.",
    database_sync_busy:
      "Another sync is holding this database. Wait for it to finish, then preview again.",
    sync_snapshot_limit:
      "The database exceeds this sync operation’s bounded transfer size. No successful sync has been reported.",
    sync_peer_not_configured:
      "This server is not configured as a trusted synchronization peer.",
    foreign_key_conflict:
      "The selected rows would leave broken references. Resolve the conflicting keys before trying again.",
    sync_plan_expired: "This preview expired. Run a fresh preview.",
    sync_job_not_found: SYNC_JOB_MISSING_ERROR,
    sync_plan_limit:
      "Existing previews must expire before another can be created.",
    sync_requires_primary_keys:
      "Every included table must have a primary key before synchronization.",
    sync_requires_innodb_tables:
      "Every included table must be an InnoDB table before synchronization.",
    sync_tables_have_triggers:
      "Synchronization cannot safely copy tables with triggers. No data was synchronized.",
    default:
      "Unable to synchronize. Check peer connectivity and configuration, then preview again.",
  },
};
export const KEY_ADMIN_SERVERS_AI_SERVER = `${ADMIN_FOLDER}/servers_ai_server`;
export const KEY_ADMIN_REPOSITORY_AI = `${ADMIN_FOLDER}/repository_ai`;
export const KEY_ADMIN_SERVERS_CLIENTS_TITLE = `${ADMIN_FOLDER}/servers_clients_title`;
export const KEY_ADMIN_SERVERS_CLIENTS_NOTE = `${ADMIN_FOLDER}/servers_clients_note`;
export const KEY_ADMIN_SERVERS_CLIENTS_LOADING = `${ADMIN_FOLDER}/servers_clients_loading`;
export const KEY_ADMIN_SERVERS_CLIENTS_EMPTY = `${ADMIN_FOLDER}/servers_clients_empty`;
export const KEY_ADMIN_SERVERS_CLIENTS_ERROR = `${ADMIN_FOLDER}/servers_clients_error`;
export const KEY_ADMIN_SERVERS_CLIENTS_USER = `${ADMIN_FOLDER}/servers_clients_user`;
export const KEY_ADMIN_SERVERS_CLIENTS_BROWSER = `${ADMIN_FOLDER}/servers_clients_browser`;
export const KEY_ADMIN_SERVERS_CLIENTS_STARTED = `${ADMIN_FOLDER}/servers_clients_started`;
export const KEY_ADMIN_SERVERS_CLIENTS_SEEN = `${ADMIN_FOLDER}/servers_clients_seen`;
export const KEY_ADMIN_SERVERS_CLIENTS_EXPIRES = `${ADMIN_FOLDER}/servers_clients_expires`;
export const KEY_ADMIN_SERVERS_CLIENTS_REFRESH = `${ADMIN_FOLDER}/servers_clients_refresh`;
export const KEY_ADMIN_SERVERS_EDIT_ROLE = `${ADMIN_FOLDER}/servers_edit_role`;
export const KEY_ADMIN_SERVERS_SAVE_ROLE = `${ADMIN_FOLDER}/servers_save_role`;
export const KEY_ADMIN_SERVERS_CANCEL_ROLE = `${ADMIN_FOLDER}/servers_cancel_role`;
export const KEY_ADMIN_SERVERS_EDIT_TITLE = `${ADMIN_FOLDER}/servers_edit_title`;
export const KEY_ADMIN_SERVERS_SAVE_TITLE = `${ADMIN_FOLDER}/servers_save_title`;
export const KEY_ADMIN_SERVERS_CANCEL_TITLE = `${ADMIN_FOLDER}/servers_cancel_title`;

export const KEY_REFERENCE_TITLE = `${ADMIN_FOLDER}/reference`;
export const KEY_ADMIN_REFERENCE_LOADING = `${ADMIN_FOLDER}/reference_loading`;
export const KEY_ADMIN_REFERENCE_ERROR = `${ADMIN_FOLDER}/reference_error`;
export const KEY_ADMIN_REFERENCE_EMPTY = `${ADMIN_FOLDER}/reference_empty`;
export const KEY_COMMITS_TITLE = `${ADMIN_FOLDER}/commits`;
export const KEY_ADMIN_SOCIAL_TITLE = `${ADMIN_FOLDER}/social`;
export const KEY_ADMIN_SOCIAL_PAGE_TITLE = `${ADMIN_FOLDER}/social_page_title`;
export const KEY_ADMIN_SOCIAL_LOADING = `${ADMIN_FOLDER}/social_loading`;
export const KEY_ADMIN_SOCIAL_ERROR = `${ADMIN_FOLDER}/social_error`;
export const KEY_ADMIN_SOCIAL_REFRESH = `${ADMIN_FOLDER}/social_refresh`;
export const KEY_ADMIN_SOCIAL_REFRESHING = `${ADMIN_FOLDER}/social_refreshing`;
export const KEY_ADMIN_SOCIAL_LAST_REFRESHED = `${ADMIN_FOLDER}/social_last_refreshed`;
export const KEY_ADMIN_SOCIAL_STALE = `${ADMIN_FOLDER}/social_stale`;
export const KEY_ADMIN_SOCIAL_REFRESH_WARNING = `${ADMIN_FOLDER}/social_refresh_warning`;
export const KEY_ADMIN_ACCOUNTS = "admin/accounts";
export const KEY_ADMIN_ACCOUNTS_TITLE = "admin/accounts_title";
export const KEY_ADMIN_ACCOUNTS_LOADING = "admin/accounts_loading";
export const KEY_ADMIN_ACCOUNTS_ERROR = "admin/accounts_error";
export const KEY_ADMIN_ACCOUNTS_EMPTY = "admin/accounts_empty";
export const KEY_ADMIN_CHAT = "admin/chat";
export const KEY_ADMIN_CHAT_STATUS = "admin/chat_status";
export const KEY_ADMIN_CHAT_MODE = "admin/chat_mode";
export const KEY_ADMIN_CHAT_GENERAL = "admin/chat_general";
export const KEY_ADMIN_CHAT_REFERENCE = "admin/chat_reference";
export const KEY_ADMIN_CHAT_REFERENCE_NOTE = "admin/chat_reference_note";
export const KEY_ADMIN_CHAT_MODE_NOTE = "admin/chat_mode_note";
export const KEY_ADMIN_CHAT_EMPTY_TITLE = "admin/chat_empty_title";
export const KEY_ADMIN_CHAT_EMPTY_NOTE = "admin/chat_empty_note";
export const KEY_ADMIN_CHAT_PLACEHOLDER = "admin/chat_placeholder";
export const KEY_ADMIN_CHAT_ATTACH = "admin/chat_attach";
export const KEY_ADMIN_CHAT_REMOVE = "admin/chat_remove";
export const KEY_ADMIN_CHAT_SEND = "admin/chat_send";
export const KEY_ADMIN_CHAT_STOP = "admin/chat_stop";
export const KEY_ADMIN_CHAT_WORKING = "admin/chat_working";
export const KEY_ADMIN_CHAT_ERROR = "admin/chat_error";
export const KEY_ADMIN_CHAT_FILES_NOTE = "admin/chat_files_note";
export const KEY_ADMIN_CHAT_FILE_ERRORS = "admin/chat_file_errors";
export const KEY_ADMIN_CHAT_RESPONSE_ERRORS = "admin/chat_response_errors";
export const KEY_ADMIN_CHAT_TITLE = "admin/chat_title";
export const KEY_ADMIN_OVERVIEW = `${ADMIN_FOLDER}/admin_overview`;
export const KEY_ADMIN_SERVERS = `${ADMIN_FOLDER}/servers`;
export const KEY_ADMIN_SERVERS_TITLE = `${ADMIN_FOLDER}/servers_title`;
export const KEY_ADMIN_SERVERS_THIS_SERVER = `${ADMIN_FOLDER}/servers_this_server`;
export const KEY_ADMIN_SERVERS_ROLE_LABEL = `${ADMIN_FOLDER}/servers_role_label`;
export const KEY_ADMIN_SERVERS_PUBLIC_ADDRESS_LABEL = `${ADMIN_FOLDER}/servers_public_address_label`;
export const KEY_ADMIN_SERVERS_HEALTH_LABEL = `${ADMIN_FOLDER}/servers_health_label`;
export const KEY_ADMIN_SERVERS_VERSION_LABEL = `${ADMIN_FOLDER}/servers_version_label`;
export const KEY_ADMIN_SERVERS_UPTIME_LABEL = `${ADMIN_FOLDER}/servers_uptime_label`;
export const KEY_ADMIN_SERVERS_STARTED_LABEL = `${ADMIN_FOLDER}/servers_started_label`;
export const KEY_ADMIN_SERVERS_CHECKED_LABEL = `${ADMIN_FOLDER}/servers_checked_label`;
export const KEY_ADMIN_SERVERS_SCOPE_NOTE = `${ADMIN_FOLDER}/servers_scope_note`;
export const KEY_ADMIN_SERVERS_DEPENDENT_HEALTH_TITLE = `${ADMIN_FOLDER}/servers_dependent_health_title`;
export const KEY_ADMIN_SERVERS_HEALTH_REFRESH_NOTE = `${ADMIN_FOLDER}/servers_health_refresh_note`;
export const KEY_ADMIN_SERVERS_DATA_SERVER = `${ADMIN_FOLDER}/servers_data_server`;
export const KEY_ADMIN_SERVERS_ASSET_SERVER = `${ADMIN_FOLDER}/servers_asset_server`;
export const KEY_ADMIN_SERVERS_ADMIN_SERVER = `${ADMIN_FOLDER}/servers_admin_server`;
export const KEY_ADMIN_SERVERS_UI_SERVER = `${ADMIN_FOLDER}/servers_ui_server`;
export const KEY_ADMIN_SERVERS_TILES_SERVER = `${ADMIN_FOLDER}/servers_tiles_server`;
export const KEY_ADMIN_SERVERS_REFRESH_ERROR = `${ADMIN_FOLDER}/servers_refresh_error`;
export const KEY_ADMIN_SERVERS_ADD_SERVER = `${ADMIN_FOLDER}/servers_add_server`;
export const KEY_ADMIN_SERVERS_DELETE_SERVER = `${ADMIN_FOLDER}/servers_delete_server`;
export const KEY_ADMIN_SERVERS_CONFIRM_DELETE = `${ADMIN_FOLDER}/servers_confirm_delete`;
export const KEY_ADMIN_SERVERS_SERVER_URL_PLACEHOLDER = `${ADMIN_FOLDER}/servers_server_url_placeholder`;
export const KEY_ADMIN_SERVERS_CONFIRM_URL = `${ADMIN_FOLDER}/servers_confirm_url`;
export const KEY_ADMIN_SERVERS_CANCEL_URL = `${ADMIN_FOLDER}/servers_cancel_url`;
export const KEY_ADMIN_SERVERS_SELF_URL = `${ADMIN_FOLDER}/servers_self_url`;
export const KEY_ADMIN_SERVERS_INVALID_URL = `${ADMIN_FOLDER}/servers_invalid_url`;
export const KEY_ADMIN_SERVERS_URL_ACCEPTED = `${ADMIN_FOLDER}/servers_url_accepted`;
export const KEY_ADMIN_SERVERS_MAIN_SERVER_ROLE = `${ADMIN_FOLDER}/servers_main_server_role`;
export const KEY_ADMIN_SERVERS_UNAVAILABLE = `${ADMIN_FOLDER}/servers_unavailable`;
export const KEY_ADMIN_SERVERS_SECONDS = `${ADMIN_FOLDER}/servers_seconds`;
export const KEY_ADMIN_SERVERS_STATUS_READY = `${ADMIN_FOLDER}/servers_status_ready`;
export const KEY_ADMIN_SERVERS_STATUS_STARTING = `${ADMIN_FOLDER}/servers_status_starting`;
export const KEY_ADMIN_SERVERS_STATUS_HEALTHY = `${ADMIN_FOLDER}/servers_status_healthy`;
export const KEY_ADMIN_SERVERS_STATUS_DEGRADED = `${ADMIN_FOLDER}/servers_status_degraded`;
export const KEY_ADMIN_SERVERS_STATUS_STOPPED = `${ADMIN_FOLDER}/servers_status_stopped`;
export const KEY_ADMIN_SERVERS_STATUS_FAILED = `${ADMIN_FOLDER}/servers_status_failed`;
export const KEY_ADMIN_SETTINGS = `${ADMIN_FOLDER}/admin_settings`;
export const KEY_ADMIN_STATUS = `${ADMIN_FOLDER}/admin_status`;
export const KEY_ADMIN_STATUS_REFRESH = `${ADMIN_FOLDER}/admin_status_refresh`;
export const KEY_ADMIN_COMMITS_TITLE = `${ADMIN_FOLDER}/admin_commits`;
export const KEY_ADMIN_LOGS = `${ADMIN_FOLDER}/admin_logs`;
export const KEY_ADMIN_COMMITS_LOADING = `${ADMIN_FOLDER}/admin_commits_loading`;
export const KEY_ADMIN_COMMITS_ERROR = `${ADMIN_FOLDER}/admin_commits_error`;
export const KEY_ADMIN_COMMIT_REPOSITORY = `${ADMIN_FOLDER}/commit_repository`;
export const KEY_ADMIN_COMMIT_HASH = `${ADMIN_FOLDER}/commit_hash`;
export const KEY_ADMIN_COMMIT_DATE = `${ADMIN_FOLDER}/commit_date`;
export const KEY_ADMIN_COMMIT_AUTHOR = `${ADMIN_FOLDER}/commit_author`;
export const KEY_ADMIN_COMMIT_MESSAGE = `${ADMIN_FOLDER}/commit_message`;
export const KEY_ADMIN_COMMIT_FILES = `${ADMIN_FOLDER}/commit_files`;
export const KEY_ADMIN_COMMIT_CREATED = `${ADMIN_FOLDER}/commit_created`;
export const KEY_ADMIN_COMMIT_REMOVED = `${ADMIN_FOLDER}/commit_removed`;
export const KEY_ADMIN_COMMIT_CHANGES = `${ADMIN_FOLDER}/commit_changes`;
export const KEY_ADMIN_COMMIT_INSERTED = `${ADMIN_FOLDER}/commit_inserted`;
export const KEY_ADMIN_COMMIT_DELETED = `${ADMIN_FOLDER}/commit_deleted`;
export const KEY_ADMIN_REPOSITORY_MAIN = `${ADMIN_FOLDER}/repository_main`;
export const KEY_ADMIN_REPOSITORY_ADMIN = `${ADMIN_FOLDER}/repository_admin`;
export const KEY_ADMIN_REPOSITORY_DATA = `${ADMIN_FOLDER}/repository_data`;
export const KEY_ADMIN_REPOSITORY_TILES = `${ADMIN_FOLDER}/repository_tiles`;
export const KEY_ADMIN_REPOSITORY_ASSETS = `${ADMIN_FOLDER}/repository_assets`;
export const KEY_ADMIN_REPOSITORY_UI = `${ADMIN_FOLDER}/repository_ui`;
export const KEY_ADMIN_REPOSITORY_ALL = `${ADMIN_FOLDER}/repository_all`;
export const KEY_ADMIN_REPOSITORY_NONE = `${ADMIN_FOLDER}/repository_none`;
export const KEY_ADMIN_COPY_HASH = `${ADMIN_FOLDER}/copy_full_hash`;
export const KEY_ADMIN_VIEW_GITHUB = `${ADMIN_FOLDER}/view_github`;
export const APP_ADMIN_TEXT = {
  ...Object.fromEntries(
    Object.entries(instrument_transfer_copy).map(([key, value]) => [
      INSTRUMENT_TRANSFER_TEXT[key],
      value,
    ]),
  ),
  [KEY_ADMIN_SERVERS_AI_SERVER]: "AI server",
  [KEY_ADMIN_REPOSITORY_AI]: "AI",
  [KEY_ADMIN_SERVERS_CLIENTS_TITLE]: "client sessions",
  [KEY_ADMIN_SERVERS_CLIENTS_NOTE]:
    "Unexpired login sessions; this does not indicate which tabs are currently open. Anonymous clients are not tracked.",
  [KEY_ADMIN_SERVERS_CLIENTS_LOADING]: "loading client sessions…",
  [KEY_ADMIN_SERVERS_CLIENTS_EMPTY]: "No authenticated client sessions.",
  [KEY_ADMIN_SERVERS_CLIENTS_ERROR]:
    "Client information is unavailable. Local access requires an administrator session. Protected remote lists must be viewed on that server; credentials are not sent to remote servers. Older servers may need an update.",
  [KEY_ADMIN_SERVERS_CLIENTS_USER]: "user",
  [KEY_ADMIN_SERVERS_CLIENTS_BROWSER]: "browser",
  [KEY_ADMIN_SERVERS_CLIENTS_STARTED]: "session started",
  [KEY_ADMIN_SERVERS_CLIENTS_SEEN]: "last activity",
  [KEY_ADMIN_SERVERS_CLIENTS_EXPIRES]: "expires",
  [KEY_ADMIN_SERVERS_CLIENTS_REFRESH]: "refresh client sessions",
  [KEY_ADMIN_SERVERS_EDIT_ROLE]: "edit role",
  [KEY_ADMIN_SERVERS_SAVE_ROLE]: "save role (leave empty to use the default)",
  [KEY_ADMIN_SERVERS_CANCEL_ROLE]: "cancel role edit",
  [KEY_ADMIN_SERVERS_EDIT_TITLE]: "edit title",
  [KEY_ADMIN_SERVERS_SAVE_TITLE]:
    "save title (leave empty to use the server name)",
  [KEY_ADMIN_SERVERS_CANCEL_TITLE]: "cancel title edit",
  [KEY_REFERENCE_TITLE]: "Reference",
  [KEY_ADMIN_REFERENCE_LOADING]: "loading reference documents...",
  [KEY_ADMIN_REFERENCE_ERROR]: "unable to load reference documents:",
  [KEY_ADMIN_REFERENCE_EMPTY]: "no tracked Markdown documents found",
  [KEY_COMMITS_TITLE]: "Commits",
  [KEY_ADMIN_SOCIAL_TITLE]: "social",
  [KEY_ADMIN_SOCIAL_PAGE_TITLE]: "social media",
  [KEY_ADMIN_SOCIAL_LOADING]: "loading social documents...",
  [KEY_ADMIN_SOCIAL_ERROR]: "unable to load social documents:",
  [KEY_ADMIN_SOCIAL_REFRESH]: "refresh social documents",
  [KEY_ADMIN_SOCIAL_REFRESHING]: "refreshing...",
  [KEY_ADMIN_SOCIAL_LAST_REFRESHED]: "last refreshed",
  [KEY_ADMIN_SOCIAL_STALE]: "snapshot is stale",
  [KEY_ADMIN_SOCIAL_REFRESH_WARNING]: "refresh warning",
  [KEY_ADMIN_OVERVIEW]: "admin overview",
  [KEY_ADMIN_SERVERS]: "servers",
  [KEY_ADMIN_SERVERS_TITLE]: "server awareness",
  [KEY_ADMIN_SERVERS_THIS_SERVER]: "this server",
  [KEY_ADMIN_SERVERS_ROLE_LABEL]: "role",
  [KEY_ADMIN_SERVERS_PUBLIC_ADDRESS_LABEL]: "public address",
  [KEY_ADMIN_SERVERS_HEALTH_LABEL]: "health",
  [KEY_ADMIN_SERVERS_VERSION_LABEL]: "version",
  [KEY_ADMIN_SERVERS_UPTIME_LABEL]: "uptime",
  [KEY_ADMIN_SERVERS_STARTED_LABEL]: "started",
  [KEY_ADMIN_SERVERS_CHECKED_LABEL]: "health checked",
  [KEY_ADMIN_SERVERS_SCOPE_NOTE]:
    "This page describes this Fracto main server. It does not list other Fracto main servers or treat this server's specialized services as separate main servers.",
  [KEY_ADMIN_SERVERS_DEPENDENT_HEALTH_TITLE]: "dependent service health",
  [KEY_ADMIN_SERVERS_HEALTH_REFRESH_NOTE]:
    "Health indicators refresh every five seconds.",
  [KEY_ADMIN_SERVERS_DATA_SERVER]: "data server",
  [KEY_ADMIN_SERVERS_ASSET_SERVER]: "asset server",
  [KEY_ADMIN_SERVERS_ADMIN_SERVER]: "admin server",
  [KEY_ADMIN_SERVERS_UI_SERVER]: "UI server",
  [KEY_ADMIN_SERVERS_TILES_SERVER]: "tiles server",
  [KEY_ADMIN_SERVERS_REFRESH_ERROR]: "Unable to refresh server health:",
  [KEY_ADMIN_SERVERS_ADD_SERVER]: "add server",
  [KEY_ADMIN_SERVERS_DELETE_SERVER]: "delete server",
  [KEY_ADMIN_SERVERS_CONFIRM_DELETE]: "Delete {url} from this browser’s server list? Its saved title and role will also be removed. The remote server and its data will be unchanged.",
  [KEY_ADMIN_SERVERS_SERVER_URL_PLACEHOLDER]: "https://server.example.com",
  [KEY_ADMIN_SERVERS_CONFIRM_URL]: "accept server URL",
  [KEY_ADMIN_SERVERS_CANCEL_URL]: "cancel server URL entry",
  [KEY_ADMIN_SERVERS_SELF_URL]: "This address points to the current server. Use “This server” instead.",
  [KEY_ADMIN_SERVERS_INVALID_URL]:
    "Enter a valid server URL beginning with http:// or https://.",
  [KEY_ADMIN_SERVERS_URL_ACCEPTED]: "latest saved URL:",
  [KEY_ADMIN_SERVERS_MAIN_SERVER_ROLE]: "Fracto main server",
  [KEY_ADMIN_SERVERS_UNAVAILABLE]: "unavailable",
  [KEY_ADMIN_SERVERS_SECONDS]: "seconds",
  [KEY_ADMIN_SERVERS_STATUS_READY]: "ready",
  [KEY_ADMIN_SERVERS_STATUS_STARTING]: "starting",
  [KEY_ADMIN_SERVERS_STATUS_HEALTHY]: "healthy",
  [KEY_ADMIN_SERVERS_STATUS_DEGRADED]: "degraded",
  [KEY_ADMIN_SERVERS_STATUS_STOPPED]: "stopped",
  [KEY_ADMIN_SERVERS_STATUS_FAILED]: "failed",
  [KEY_ADMIN_SETTINGS]: "admin settings",
  [KEY_ADMIN_STATUS]: "admin status",
  [KEY_ADMIN_STATUS_REFRESH]: "refresh status",
  [KEY_ADMIN_COMMITS_TITLE]: "version control",
  [KEY_ADMIN_LOGS]: "admin logs",
  [KEY_ADMIN_COMMITS_LOADING]: "loading commits...",
  [KEY_ADMIN_COMMITS_ERROR]: "unable to load commits:",
  [KEY_ADMIN_COMMIT_REPOSITORY]: "repository",
  [KEY_ADMIN_COMMIT_HASH]: "hash",
  [KEY_ADMIN_COMMIT_DATE]: "date",
  [KEY_ADMIN_COMMIT_AUTHOR]: "author",
  [KEY_ADMIN_COMMIT_MESSAGE]: "message",
  [KEY_ADMIN_COMMIT_FILES]: "files",
  [KEY_ADMIN_COMMIT_CREATED]: "created",
  [KEY_ADMIN_COMMIT_REMOVED]: "removed",
  [KEY_ADMIN_COMMIT_CHANGES]: "changes",
  [KEY_ADMIN_COMMIT_INSERTED]: "inserted",
  [KEY_ADMIN_COMMIT_DELETED]: "deleted",
  [KEY_ADMIN_REPOSITORY_MAIN]: "main",
  [KEY_ADMIN_REPOSITORY_ADMIN]: "admin",
  [KEY_ADMIN_REPOSITORY_DATA]: "data",
  [KEY_ADMIN_REPOSITORY_TILES]: "tiles",
  [KEY_ADMIN_REPOSITORY_ASSETS]: "assets",
  [KEY_ADMIN_REPOSITORY_UI]: "UI",
  [KEY_ADMIN_REPOSITORY_ALL]: "all",
  [KEY_ADMIN_REPOSITORY_NONE]: "none",
  [KEY_ADMIN_COPY_HASH]: "copy full hash to clipboard",
  [KEY_ADMIN_VIEW_GITHUB]: "view in GitHub",
  [KEY_ADMIN_ACCOUNTS]: "accounts",
  [KEY_ADMIN_ACCOUNTS_TITLE]: "user accounts",
  [KEY_ADMIN_ACCOUNTS_LOADING]: "loading user accounts...",
  [KEY_ADMIN_ACCOUNTS_ERROR]: "unable to load user accounts:",
  [KEY_ADMIN_ACCOUNTS_EMPTY]: "no user accounts found",
  [KEY_ADMIN_CHAT]: "chat",
  [KEY_ADMIN_CHAT_TITLE]: "fracto AI",
  [KEY_ADMIN_CHAT_MODE]: "Answer mode",
  [KEY_ADMIN_CHAT_GENERAL]: "General chat",
  [KEY_ADMIN_CHAT_REFERENCE]: "App reference",
  [KEY_ADMIN_CHAT_REFERENCE_NOTE]:
    "Ask about the app in up to 512 characters. Answers quote the published app guide with citations; they do not check live state. Each question stands alone. Files are available in General chat.",
  [KEY_ADMIN_CHAT_MODE_NOTE]: "Switching modes starts a new conversation.",
  [KEY_ADMIN_CHAT_STATUS]:
    "Chat uses the local AI server. Access requires an administrator login or the explicit private-lab chat setting. Attached file text is sent with your message; files and conversations are not saved.",
  [KEY_ADMIN_CHAT_EMPTY_TITLE]: "Start a conversation",
  [KEY_ADMIN_CHAT_EMPTY_NOTE]:
    "Ask a question, then follow up. Recent messages provide context; this conversation is cleared when you leave the page.",
  [KEY_ADMIN_CHAT_PLACEHOLDER]: "Write a message to fracto AI...",
  [KEY_ADMIN_CHAT_ATTACH]: "Attach files",
  [KEY_ADMIN_CHAT_REMOVE]: "Remove file",
  [KEY_ADMIN_CHAT_SEND]: "Send",
  [KEY_ADMIN_CHAT_STOP]: "Stop",
  [KEY_ADMIN_CHAT_WORKING]: "Generating response...",
  [KEY_ADMIN_CHAT_ERROR]:
    "The response was interrupted or unavailable. Any text shown may be incomplete. Check your administrator login, message length, and AI server availability, then try again.",
  [KEY_ADMIN_CHAT_RESPONSE_ERRORS]: {
    CHAT_REFERENCE_UNAVAILABLE:
      "App reference is unavailable. An administrator must publish the app guide and enable its reference skill. You can still use General chat.",
    CHAT_REFERENCE_QUESTION:
      "Use a short app question with at most 512 characters and 12 keywords, without files.",
    CHAT_MEMORY_PRESSURE:
      "The AI server cannot start generation because available memory is below its configured reserve. Free memory or adjust the private-lab memory setting before retrying.",
    CHAT_DISK_PRESSURE:
      "The AI server cannot start generation because free disk space is below its configured reserve.",
    CHAT_MODEL_MISSING:
      "The configured local AI model is not installed or available.",
    CHAT_AUTH_REQUIRED:
      "Chat requires an administrator login. This server has not enabled private-lab chat access.",
    CHAT_FORBIDDEN:
      "Chat access was denied. Use the configured UI address and an enabled administrator account, or the explicit private-lab chat setting.",
    CHAT_BUSY:
      "The local AI server is busy. Wait for the current generation to finish, then try again.",
    CHAT_TIMEOUT:
      "The AI response timed out. Any text shown is incomplete; try a shorter request.",
    CHAT_REQUEST_TOO_LARGE:
      "This message exceeds the chat context limit. Shorten it or remove attachments.",
  },
  [KEY_ADMIN_CHAT_FILES_NOTE]:
    "Attach up to 4 UTF-8 TXT, Markdown, JSON or CSV files, 4 KiB each. Message and file text must fit within 8 KiB together. PDF and image support is not available yet.",
  [KEY_ADMIN_CHAT_FILE_ERRORS]: {
    CHAT_REFERENCE_QUESTION:
      "Use a short app question with at most 512 characters, without files.",
    CHAT_FILE_TYPE: "Choose a TXT, Markdown, JSON or CSV file.",
    CHAT_FILE_SIZE:
      "This file exceeds the 4 KiB limit. Use a smaller file or excerpt.",
    CHAT_FILE_COUNT: "Attach no more than four files to a message.",
    CHAT_FILE_NAME: "Use a shorter file name (at most 128 UTF-8 bytes).",
    CHAT_FILE_ENCODING:
      "This file must contain UTF-8 text, without binary data.",
    CHAT_FILE_EMPTY: "This file is empty. Choose a file containing text.",
    CHAT_FILE_JSON:
      "This file contains invalid JSON. Correct it before attaching it.",
    CHAT_FILE_PENDING:
      "Wait for the files to finish reading, or remove the failed attachment.",
    CHAT_REQUEST_TOO_LARGE:
      "The message and file text exceed the 8 KiB context limit. Shorten the message or remove files; nothing has been sent.",
    default:
      "Unable to read this attachment. Check the file format and try again.",
  },
};

export const SERVER_TAB_TEXT = {
  general: "general",
  config: "config",
  meshes: "meshes",
  database: "database",
  instruments: "instruments",
  clients: "clients",
  telemetry: "telemetry",
};

export const MESH_LEVEL_TEXT = {
  title: "Mesh levels on this server",
  operatorHelp: "Choose levels 3 to 34, separated by commas. New levels require both servers. If a peer goes offline, add one of its previously shared levels here to take over. The peer drops that level when it reconnects. Start clients in Mesh Production under Automation.",
  preparing:"Preparing level",
  help: "Enter exact levels from 2 to 34, separated by commas. Leave blank and save to pause. Changes apply only to this server. A new level must be free on every configured peer.",
  current: "Saved levels", effective: "Active levels", idle: "Paused / no levels",
  pending: "A server-owned settings change is in progress. Reload to check its result.",
  invalid: "Use whole numbers from 2 to 34 without duplicates.",
  busy: "Wait for this server's jobs and mesh sync to finish before changing levels.",
  localHelp: "Choose levels 3 to 34, separated by commas. New levels use the tile index. This server checks tile data as meshes are built. Sharing catches up when the peer is available. Avoid assigning the same level twice. Start clients in Mesh Production under Automation.",
  localBusy: "You can add levels during production. Finish active work before removing levels.",
  delivery: "Outgoing mesh copies",
  copyTuning: "Replication speed",
  copyHelp: "These settings apply to new outgoing batches on this server. Batches may be smaller to fit the 16 MiB transfer limit.",
  copyBatch: "Meshes per batch",
  copyParallel: "Parallel batches",
  copyApply: "Apply replication settings",
  copySaving: "Applying…",
  copyReset: "Discard edits",
  copyChanged: "Settings changed on this server. Discard edits to load the current values.",
  copyFailed: "Could not save replication settings. Check the tiles service and try again.",
  copySaved: "Replication settings saved.",
  queuedCopies: "Pending",
  retryCopies: "Retrying",
  conflictCopies: "Conflicts",
  lastCopy: "Last confirmed copy",
  noCopy: "None yet",
  deliveryUnknown: "Copy status unavailable. Check the tiles service.",
  deliveryIssue: "Last copy problem",
  copyLevel: "Level",
  deliveryFallback: "Check the peer and the affected mesh. Pending copies retry automatically.",
  deliveryHelp: {
    mesh_replica_index: "Check the receiving server’s numerical index for this level.",
    mesh_replica_coverage: "Check the receiving server’s numerical index for this tile.",
    mesh_replica_read: "Check the sending server’s stored mesh file.",
    invalid_mesh_file: "Inspect the sending server’s file for this tile.",
    mesh_checksum_mismatch: "Check the stored file against its recorded checksum.",
    mesh_request_timeout: "The receiving server timed out. Check its workload and connection.",
    mesh_window_mismatch: "Compare the neighboring numerical tiles on both servers.",
    mesh_source_mismatch: "Compare the numerical source generation and mesh build profile on both servers.",
    mesh_sync_storage_failed: "Check free space and file permissions on the receiver.",
    mesh_connection_failed: "Check the peer’s availability and network connection.",
    mesh_jobs_active: "This tile is busy. Its copy will retry automatically.",
    mesh_flight_mismatch: "Check that both servers use the same mesh build profile and production run ID.",
    mesh_replica_conflict: "Compare the two stored files before replacing either copy.",
  },
  peerWarning: "Peer coordination needs attention. Local production can continue. Check ownership before assigning overlapping levels.",
  retry: "Production is held until peer ownership can be verified.",
  save: "Save this server's levels", pause: "Clear levels / pause", reload: "Reload levels",
  loading: "Reading server settings...", saved: "This server saved its mesh levels.",
  open_remote: "Open this server to change its mesh levels",
  unrestricted: "Unrestricted legacy assignment (all levels)",
  unknown: "Not verified",
  unreachable: "Unavailable for coordination (last known levels shown)",
  members: "Mesh group ownership", server: "Server", this_server: "This server",
  interrupted: "Save could not be confirmed. Reload the server's saved levels before trying again.",
  unavailable: "Cannot verify all configured mesh servers. Check their connections and versions.",
  errors: {
    invalid_mesh_peer_configuration: "FRACTO_MESH_LEVEL_PEERS must list distinct, configured trusted peer URLs for this mesh group. Correct it and recreate the application container.",
    mesh_peer_origin_rejected: "The configured peer rejected a server request as a browser request. Check the admin endpoint and peer software version.",
    mesh_operator_source:"A numerical tile is missing or invalid. Repair its source and retry.",
    mesh_operator_mismatch:"Level data differs between the paired servers. Reload before retrying.",
    overlapping_mesh_levels: "A requested level belongs to, or is reserved by, another server. Release it on that server first.",
    mesh_membership_changed: "Mesh membership differs from the saved group. Production is held; restore the configured trusted peers before retrying.",
    mesh_duplicate_server_id: "Two endpoints report the same server identity. Resolve the duplicate before starting production.",
    mesh_policy_upgrade_required: "Upgrade the admin and tiles services on every mesh server to use server-owned levels.",
    mesh_policy_starting: "Production is waiting for peer ownership verification.",
    mesh_assignment_changed: "Settings changed in another session. Reload before saving.",
    mesh_jobs_active: "Wait for local production and mesh synchronization to finish.",
    mesh_peer_unavailable: "A mesh server is offline. Only previously shared levels with a confirmed peer claim can be taken over.",
    mesh_takeover_pending: "Wait for the other server to acknowledge the takeover before releasing this level.",
    mesh_connection_failed: "The other mesh server is unreachable.",
    mesh_request_timeout: "The other mesh server did not respond in time.",
  },
};

export const MESH_SHARING_TEXT = {
  title: "Automatic Mesh Sharing",
  tuningHelp: "To change outgoing copies, open Meshes under This server on the sending host.",
  parallelBatches: "Parallel batches",
  enable: "Enable sharing with",
  help: "This server controls its own permissions. Enable compatible directions on both servers. Turning sharing off retains queued files. Transfers already in progress may finish.",
  local: "This server",
  direction: "Direction on this server",
  both: "Send and receive",
  send: "Send only",
  receive: "Receive only",
  batch: "Meshes per batch",
  parallel: "Parallel transfers",
  retry: "Retry interval in seconds",
  save: "Save local settings",
  saving: "Saving…",
  reset: "Discard edits",
  refresh: "Refresh",
  loading: "Loading sharing settings…",
  saved: "Local settings saved.",
  changed: "Settings changed elsewhere. Discard edits to load the latest settings.",

  unavailable: "Cannot confirm local settings. Refresh before retrying.",
  monitor: "Delivery monitor",
  status: "Sharing status",
  off: "Sending disabled",
  blocked: "Receiver disabled",
  on: "Enabled",
  sending: "Transferring",
  unknown: "Unavailable",
  pending: "Pending, including active",
  active: "Active meshes",
  retrying: "Waiting to retry",
  stored: "Successful transfers",
  duplicates: "Already present",
  failures: "Failed or deferred attempts",
  conflicts: "Conflicts",
  bytes: "Data delivered",
  rate: "Average delivery rate · 60 s",
  lastSync: "Last successful sync",
  lastFailure: "Last failed or deferred attempt",
  lastCheck: "Last completed reconciliation",
  checked: "Meshes checked",
  repairs: "Repairs queued",
  checkFailures: "Failed reconciliation requests",
  lastCheckFailure: "Last failed check",
  never: "Never",
  checking: "Checking peer settings…",
  offline: "Peer status unavailable. Check the peer connection, version and pair credentials. Local settings can still be saved.",
  polling: "Refreshes every 10 seconds. Transfer totals count acknowledged files for the current mesh profile.",
};

export const LOG_RETENTION_TEXT = {
  title: "Log retention",
  scan: "scan logs",
  scanning: "Scanning logs…",
  removing: "Removing reviewed files…",
  remove: "remove now",
  file: "Log file",
  modified: "Last modified",
  size: "Size",
  sizeUnits: ["B", "K", "M"],
  expired: "This review expired. Scan again before removing files.",
  unavailable: "Log scanning is unavailable. Check that the server is running the updated admin service.",
  uncertain: "Removal could not be verified. Scan again to check the remaining files.",
  unreadable: n => `${n} entries could not be inspected and will be left in place.`,
  summary: ({count, days, files}) => `${count || "No"} log ${count===1?"file":"files"} older than ${days} ${days===1?"day":"days"}.` + (count > files.length ? ` Showing ${files.length}. Scan again after removal to review the rest.` : ""),
  confirm: (n, size, name) => `Remove the ${n} listed ${n===1?"file":"files"} (${size}) from ${name}? This cannot be undone.`,
  done: ({removed,skipped,failed},size) => `Removed ${removed} (${size}). Skipped ${skipped}. Failed ${failed}.`,
};

export function inference_status_text(inference) {
  const states = {
    ready: "ready",
    disabled: "disabled",
    unavailable: "engine unavailable",
    configuration_error: "configuration error",
    model_missing: "model missing",
    warming: "warming up",
    checking: "checking",
    busy: "busy",
  };
  if (!inference || !["required", "optional", "disabled"].includes(inference.policy))
    return "AI inference: not reported";
  if (inference.policy === "disabled") return "AI inference: disabled";
  const state = Object.hasOwn(states, inference.state) ? states[inference.state] : "unknown";
  return "AI inference: " + state + " (" + inference.policy + ")";
}


export const MESH_ONBOARDING_TEXT = {
  title: "Lab mesh membership",
  help: "Create an invitation on an existing server, enter it on the new server, then approve the request here. Every current member must be online and idle. Joining does not assign a mesh level.",
  identity: "Server identity",
  address: "This server's address",
  address_help: "Use the LAN or proxy address other servers can reach, not localhost. Keep this server running during enrollment.",
  invite_title: "Invite a server to this lab", invite: "Create invitation",
  invitation_ready: "Invitation created. Copy the code to the new server's own UI.",
  invitation_code: "Invitation code", copy_help: "On the new server, enter this server's address and this code.",
  expires: "This invitation expires after 10 minutes and can be used once.",
  join_title: "Join an existing lab", group_address: "Inviting server's address", join_code: "Invitation code to join",
  join: "Request to join", request_sent: "Join request sent. Approve it on the inviting server.",
  requires_pause: "Only an unassigned new or standalone server can join. Clear its levels locally first; a server already in a multi-server group cannot join another group.",
  requests: "Requests awaiting membership approval", approve: "Approve membership", reject: "Reject request",
  pending: "Membership is being coordinated. Production stays held until every member confirms the change. Interrupted operations resume automatically.",
  cancel: "Cancel join request", cancelled: "Join request cancelled. This server still has no assigned levels.",
  aborted: "The group changed while approval was in progress. This join was aborted safely; review the group and create a new invitation.",
  updated: "Membership response recorded. The server will verify the group before enabling production.",
  refresh: "Refresh membership", unavailable: "The membership operation could not be confirmed. Refresh to check its durable state before retrying.",
  join_state: {
    requesting: "Waiting to contact the inviting server. This server remains paused.",
    accepted: "Waiting for approval on the inviting server. This server remains paused.",
    prepared: "The group is coordinating membership. This server remains paused.",
    joined: "Joined the lab. Set a level locally when group verification completes.",
    rejected: "The join was rejected or aborted. This server remains unassigned.",
    cancelled: "Join request cancelled. This server remains unassigned.",
  },
  errors: {
    mesh_invitation_invalid: "The invitation is invalid, expired or already used. Create a new invitation on the existing server.",
    mesh_join_requires_pause: "The new server must have no assigned levels, active work or other multi-server membership before joining.",
    mesh_membership_busy: "Wait for active mesh work, level changes and previous membership operations to finish, then retry.",
    mesh_membership_pending: "A membership operation is pending. Its durable state will recover automatically; do not force a new membership.",
    mesh_membership_changed: "The group's membership or level settings changed. Refresh and review the request again.",
    overlapping_mesh_levels: "Assigned levels overlap. Resolve them through each owner's UI before approving membership.",
    mesh_duplicate_server_id: "A server identity or address is duplicated. Resolve the duplicate before joining.",
    mesh_policy_upgrade_required: "Every server must support adding members to the mesh group from the admin panel. Update older servers before approving this request.",
  },
};

export const SERVER_CONFIG_TEXT = {
  title: "Server environment configuration",
  help: "Saved server overrides take precedence over the deployment environment. Active values come from the running processes. Saving does not restart the server.",
  remote: "This server is read-only. Open its own UI to edit configuration. Verified lab peers allow redacted inspection automatically. Authenticated deployments require configuration access here and FRACTO_CONFIG_PEER_READ=true on the selected server.",
  open: "Open this server to edit",
  refresh: "Refresh",
  search: "Filter variable names",
  issues: "Only issues or pending changes",
  variable: "Variable",
  defaultLabel: "Default",
  bounds: (min, max) => "Allowed range: " + (min ?? "unbounded") + " to " + (max ?? "unbounded"),
  active: "Active",
  saved: "Saved / default",
  edit: "Change",
  apply: "Apply live changes after saving",
  preview: "Validate changes",
  save: "Save changes",
  retry: "Retry live application",
  clear: "Discard draft",
  empty: "No matching variables.",
  missing: "Unset",
  hidden: "Hidden",
  present: "Value is set",
  noValue: "No value",
  pending: "Pending application",
  unavailable: "Service snapshot unavailable",
  unregistered: "Unregistered: only literal-string validation is available.",
  set: "Set override",
  reset: "Use deployment value",
  unset: "Remove variable",
  keep: "Keep current value",
  secret: "Enter a replacement; existing secrets are never returned.",
  accessTitle: "Administrator sign-in required",
  accessHelp: "Sign in as an enabled administrator on this server. Lab mode provides access automatically when authentication is disabled and lab sync access is enabled; browser pairing is no longer used.",
  labAccess: "Lab access is enabled. Configuration editing is available only for the server serving this browser; no pairing is required.",
  valid: "Validation passed. Review the changes, then save.",
  savedMessage: "Changes saved.",
  restart: "Application restart required for pending settings. Restart from this server's host checkout, then refresh to verify the active values.",
  rebuild: "Image rebuild required; this setting is deployment-managed.",
  conflict: "The server restarted or its configuration changed. Refresh before editing again.",
  unavailableMessage: "Configuration could not be loaded. Open the selected server to inspect it locally.",
  live: "Live application available",
  restartLabel: "Application restart required",
  readOnly: "Read-only",
  source: "Source",
  scopes: "Running services",
  validationFailed: "Correct the validation issues before saving.",
};
