# UI backend clients

TelemetryBackend.js is a read-only credentialed HTTP/WebSocket client for the discovered local main origin, retaining same-origin production proxy prefixes. It never receives ingestion tokens or contacts arbitrary peer origins.

`RemoteServerHealth.js` probes `/api/main/healthz` first on public/proxied server
addresses. `/healthz` there can be UI HTML with no CORS permission, not a main
health endpoint. Direct UI ports 3006/3106 map to main ports 3001/3101, which use
`/healthz` directly. Custom-port fallback discovery is retained and cached; all
health requests omit credentials and remain readable JSON requests, never opaque
`no-cors` requests.

Legacy `TilesBackend.upload_points` sends only its URL and point payload.
`Access-Control-Allow-*` and exposed-header policies belong to the remote server's
response; browser requests do not set them or attempt a `no-cors` workaround.

`TilesBackend.start_terrain_cache` and `terrain_cache_job` start/poll the
freeform selected-entry terrain-cache test on the tiles service.
`TilesBackend.mesh_heat_map` and `mesh_inventory` provide abortable JSON reads
for the transforms page's viewport map and inventory revision checks.

The modules in this directory are thin browser-side clients for Fracto's backend services. They keep request construction and service-specific payload handling out of page components; they do not start servers, provide a proxy, or define a shared API client.

All modules use named exports and a default class export. Import them with the `.jsx` extension:

```js
import DataBackend from "../backend/DataBackend.jsx";

DataBackend.get_orbitals({ x: -0.75, y: 0.1 }, 200, (data) => {
  // update component state with the service response
});
```

## Clients

### `DataBackend.jsx`

`query_table()` leaves ordering to the data service: tiles are ordered by
`short_code DESC`, while tables with numeric IDs use `id DESC`. The Tiles query
tab previews the live `tiles` table; the seed table is staged separately until
validated and promoted.

`stored_orbitals(core, signal, after)`, `stored_orbital(id, signal)`, and
`orbital_discovery_job(id, signal)` provide abortable persistent-orbital reads.
`calculate_bailiwick_orbitals(id, signal)` calls the narrow browser route with
an empty body: the server loads that table entry's core and sets bounded search
settings. It never sends an internal service credential to the browser.

Calls the data service (normally port 3002) for minibrot listings, orbital data, lore listings/content, Farey sequences, backups, and query-table records. Most query methods use callbacks and defer the request by 250 ms. `get_orbitals()` receives the legacy series and survey job ID; `start_seed_survey()` starts only the worker-backed survey for a focal point, and `get_seed_survey_job()` polls cumulative progress or the final result. `get_farey_sequence()` is asynchronous and caches its filtered result in `DataBackend.FAREY_SEQUENCE`; it keeps positive terms with denominators up to 128. `lore_storage()` sends a JSON `PUT` and does not return the saved record.

`start_seed_survey(focal_point, grid_size, half_span, iteration_limit, callback,
options)` sends `grid_size` independently of `options.canvas_size` (defaults to
grid size). Optional `sampling` and `encoding` default to `bounds` and `rows`.
`SeedSurveyCanvas` supplies these options; the data service validates dimensions
against its configured capacity and echoes them in job metadata.

### `AssetsBackend.jsx`

Calls the asset service (normally port 3003) to render an image, and the data service to add images to the gallery or load assets and lore content. Successful list methods return the service's `result` field; failures are generally logged and represented by an empty array or returned error value.

### `TilesBackend.jsx`

Mesh production and work requests share one UUID v4 per loaded document so the
server can distinguish worker leases without a login in lab mode. HTTP LAN UIs
use `crypto.getRandomValues` when the secure-context `crypto.randomUUID` API is
unavailable. Reloaded or duplicated documents receive independent IDs; these IDs
are worker labels, not credentials, and do not bypass server level/overlap checks.

Calls the tile service (normally port 3004) for heat-map/canvas buffers, cache status, and tile coverage. The legacy `upload_points()` helper targets the build-time `VITE_FRACTO_PROD_URL` endpoint; it does not read `config/network.json`. It is a remote write and should only be used with the intended environment.

### `MinibrotBackend.jsx`

Publishes minibrot/bailiwick records to the data service (normally port 3002). It exports `get_ideal_level()` and status constants (`BIN_VERB_*`) used by study components. `save_bailiwick()` converts the points and display settings into the service payload, then reports completion through its optional callback.

### `ServerBackend.jsx`, `AdminBackend.jsx`, and `LogsBackend.jsx`

Contain requests for the main server health/readiness endpoints, admin-service
version information, commit summaries, normalized tag events, and log endpoints
respectively. `AdminBackend.commits()` keeps `commits`, `tag_events`, and the
raw `tag_records` as separate response collections so timeline consumers can
choose the appropriate representation. `BackendUtils.jsx` provides
the shared JSON request and query-string helpers used by these clients.
`ServerBackend.health()` and `readiness()` omit cookies because these public,
read-only responses are fetched from the main server's separate browser origin.
`health_at(url)` does the same for saved remote Fracto servers through
`RemoteServerHealth.js`. It tries `/healthz`, then `/api/main/healthz` for nginx
UI origins, validates contract version 1, and remembers the working endpoint.
Each attempt times out after four seconds (up to eight seconds during discovery).
Failed or non-health responses trigger discovery of the other route. The remote
health route must allow cross-origin reads without credentials; nginx UI HTML
fallbacks are not health responses.

`AdminBackend.users()` loads up to 1,000 allowlisted user records for the
administrator Accounts page; it uses the existing admin-only endpoint.
`reference_tree()` loads tracked Markdown paths from the admin service's fixed
repository allowlist. `reference_document(repository, path)`
fetches one selected document. Both endpoints require an enabled administrator
session, and keep server repository paths out of UI requests.

## Service origins

The clients derive service origins from the browser's current host and the configured service port from the root `constants.js`, using `utils/service_origin.jsx`. This keeps requests on the same machine when the UI is opened remotely, including the development port range.

This means that:

- backend services must be reachable from the browser using the same hostname as the UI for origin replacement to work;
- the configured production URL is still used only for the remote tile upload workflow; and
- backend CORS rules must allow the UI origin.

The clients assume browser globals (`window`, `fetch`, and in `TilesBackend` the bundled `axios` dependency). Do not import them from Node-only scripts.

## Request conventions

Most requests pass coordinates as `x`/`y` in UI objects and translate them to `re`/`im` query parameters where the service expects complex-plane values. Query parameters are assembled directly by the current implementation, so callers should pass already-normalized primitive values and avoid assuming automatic URL encoding.

Error handling is intentionally lightweight and differs by method: some methods catch errors and return an error or empty array, while callback-based methods allow fetch errors to reject or surface through their callback payload. Page components should show loading/error state appropriate to the operation rather than relying on one universal response shape.

## Adding a client method

Keep service URLs and payload formatting in the relevant client. Reuse `FETCH_JSON_HEADERS` from `pages/study/StudyUtils.jsx` for JSON reads where the surrounding client already uses it. Preserve the method's existing callback-versus-Promise style, document any new remote write, and update the consuming page only with the normalized data it needs.

When changing an endpoint, verify the corresponding backend route and test with the service running. From `servers/fracto-ui/`, run:

```powershell
npm run lint
npm run build
```

`DataBackend.get_minibrot_ray_paths(id,signal)` lazily reads shared geometry for
one selected record. `save_minibrot_ray_paths(id,payload)` saves one calculated
group using the service's version/identity/quality contract. Both return Promises
through `request_json`, include normal service credentials, and reject failed
HTTP requests. The minibrot storage adapter serializes saves and owns the lookup
timeout; list requests do not include large ray JSON. See
[the cache contract](../../../../sdk/orbitals/RAY_CACHE.md) for schema rollout,
limits and the linked published ray-theory basis.

`ServerBackend.clients()` reads the administrator-protected main `/clients`
snapshot. `clients_at(url)` discovers direct or nginx routes separately from
public health, always without remote credentials. Protected remote client lists
are viewed on that server. No client list is added to public `/healthz`.

TilesBackend.start_mesh_transform submits a captured navigator region and level to the mesh-transform queue. terrain_cache_job polls shared job status; stop_mesh_transform cancels while retaining published meshes. All accept request options including AbortSignal.

TilesBackend.mesh_file retrieves the gzip mesh asset as an ArrayBuffer with service credentials and AbortSignal support. Preview decompression stays in the tile-preview adapter.

TilesBackend.mesh_terrain requests the read-only runtime assembly manifest. mesh_url supplies authenticated worker asset URLs for the selected canonical tile files.

`DataBackend.get_wordnet_mappings(signal)` retrieves the complete database mapping
with credentials, cancellation and no HTTP caching for the worlds page.

DataBackend.save_world_notes sends notes and their original server value through
PUT /wordnet_mappings/:cardinality/notes. It never persists browser copies.

## Instrument transfer

`AdminBackend.instrument_transfer_*` wraps version-1 peer discovery, preview,
status, pinned-plan apply and cancellation on the local admin service. Requests
include browser credentials and accept an AbortSignal; browsers never handle
peer tokens or instrument bytes. `request_json` preserves structured error codes
and HTTP status while retaining existing string-error messages.

`AdminBackend.mesh_levels` uses local status/save contracts without a target URL. `BackendUtils` preserves structured server conflict details for controlled ownership feedback.

`TilesBackend.mesh_work` requests bounded long-poll waits for claim/automate.
Other work endpoints retain their existing URLs and payloads. Queued responses
reuse the same document UUID so subsequent waits retain priority on the server.

Telemetry profiling is demand-gated: three admitted viewers per server, fixed
60-second memory history, and no capture while all views are closed. Hidden,
inactive and paused UI views close immediately; overview/trace handoff keeps one
viewer identity. Private short leases and worker shared flags stop stale capture;
late records from older windows cannot appear as current activity. Readiness and
incomplete trace boundaries remain explicit. See root ADR-0019/runtime docs.

Unconnected status probes omit the viewer header, allowing disabled/access errors
to remain readable through the ordinary CORS policy. Pending upgrades time out;
failed-close notifications are delivered once, and canceled reads use AbortError
rather than masquerading as a viewer-limit response. Reconnect handling is
idempotent, so duplicate close notifications cannot multiply probes or retries.
