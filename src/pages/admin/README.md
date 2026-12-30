# Admin pages

The telemetry tab on This server lazily loads React Flow. It draws service/worker, logical-volume and data-structure rectangles with dashed API/local-payload flows; no remote internals or disk occupancy are inferred. Memory-only history is the default, with the active recording mode disclosed in overview and trace details; restart/eviction loses memory history. Optional durable recording retains restart recovery. Entity/edge selection reads bounded retained pages, errors open paginated causal traces and originating actions. Expanded graph and entity-list views support inspection. AdminServerTabs passes active state so inactive telemetry panels close sockets/abort requests. Visibility, pause, replay and retention states stay explicit.

Mesh previews show how many legacy meshes were validated/recovered with original
files retained, as well as unusable files excluded from sharing. Recovery happens
on the owning tiles service during preview; the UI never rewrites mesh data.
Progress distinguishes the metadata scan from source/receipt validation, with
the actual phase count/total and trusted/full-check counters. Older peers without
structured progress retain their existing text fallback.

Server Awareness keeps the editable title above its server tabs. General contains
the role, address, health, version, uptime and confirmed removal of broken entries.
Meshes contains assignments, sharing and synchronization. Database contains
table transfers or synchronization. Instruments contains exports. Clients
contains connected sessions. Panels mount on first use and stay mounted across
tab changes so drafts survive. Selecting another server starts on general.

This server mounts AdminLocalTransfers.jsx separately for mesh synchronization
and instrument export, with independent target selectors loaded
from each feature's configured peer allowlist intersected with the healthy
servers already shown in the page's left-hand list. No target, preview or write is
chosen automatically. Selecting a target mounts the existing controllers and
preserves their checks, confirmation flows, polling and per-peer job recovery.
`AdminServers` passes its existing local and remote health observations into the
selectors. Its existing five-second refresh updates both the left-hand list and
the dropdowns directly through props; there are no manual reload-connections
buttons. Failed peer-configuration checks retry on subsequent server-list
notifications, and a source restart refreshes the selectors' trusted allowlists.
Healthy list updates do not trigger additional peer-configuration requests.
The parent also passes the same readable labels used in
the left-hand tree, including custom titles and discovered-name fallbacks.
Dropdown option values and URL tooltips retain the actual peer addresses, so
renaming a server does not change the transfer target. `TransferPeerHealth.js`
only filters the existing observations; it creates
no fetches, timers, independent health round or freshness cache. Only known
version-1 `ready`/`healthy` observations without errors and with a startup identity
are selectable; configured peers absent from the page's server list are excluded.
The local startup ID
excludes self even through a different host/IP/proxy URL. Missing local identity
keeps targets unavailable until it can be established. Health never adds an
untrusted connection. A destination that loses health is deselected; recovery
does not automatically select it or start a transfer. Running server jobs retain
the existing leave/recovery behavior. Local target lists ignore responses after
unmount or a newer reload. Remote server entries retain their original transfer
panels.

`AdminTableTransfer.jsx` provides file export/import for This server. Its preview
shows inserts, changed IDs and destination collation warnings returned by the
data service. Changed records require an explicit authored-version choice;
destination unique-key and relationship conflicts stop the import.
The UI passes bundle files through unchanged. New exports are version 2 portable
bundles; updated destinations accept both versions 1 and 2. Unsupported engine,
column and value errors explain when an adapter cannot preserve data safely.

The selected remote server has an `AdminInstrumentTransfer` panel for a one-way
export from this server to that connection. Preview reviews matching/missing
files, transfer bytes, conflicts and required/free destination space. Apply sends
the pinned plan hash only; secrets and file bytes stay between backend services.
Negotiated source replacement shows the number of differing live files, includes
pending replacement bytes and offers an explicit export that makes the destination
package match the source. Backups are retained by the receiver. Unnegotiated
conflicts, expired plans and receivers without publication support disable Apply.
Only trusted peer configuration grants access; address-book entries alone do not.

`AdminInstrumentTransfer.jsx` owns commands, polling and per-source/destination
session-storage job IDs. Leaving the page aborts local requests without cancelling
server work; returning reattaches to status. Ambiguous writes are polled, never
automatically repeated. Cancellation waits for authoritative server status,
including publication critical sections. Missing jobs and partial failures require
a fresh preview. `InstrumentTransferModel.js` gates actions and validates receipts;
`InstrumentTransferView.jsx` renders catalog text with local centralized styles.
Completion requires matching manifest/catalog hashes and verified file/byte totals.
Use the UI on the other server to reverse direction. See the admin service's
`INSTRUMENT_TRANSFER.md` for deployment and receiver persistence requirements.

Server Awareness also renders a separate mesh-file sync panel using the shared
`AdminDatabaseSync.jsx` workflow with `kind="meshes"`. It uses `/mesh-sync` APIs,
independent stored job IDs, per-level counts, checksum conflict selection, and
file/byte progress. It shares validated mesh assets through the receiving tiles
service; SQL data and numerical tiles are not included.

The selected remote server now has an `AdminDatabaseSync.jsx` panel. It previews
an administrator-authorized two-way database merge, displays row counts and
conflicting keys/columns, requires a server preference when conflicts exist,
and polls progress through final equality verification. Job IDs are remembered
per peer in session storage. Only configured trusted peers can synchronize;
public health/address-book entries grant no database access.
If the admin service restarts or evicts a remembered job, the panel clears its
stale job ID and asks for a fresh preview instead of reporting a connectivity
failure. It does not automatically apply or select a conflict preference.
Installed tables and migration fingerprints must match. `tiles` and `automation`
remain local.
Rejected peer credentials now report the specific token/configuration correction
in both database and mesh panels, instead of the generic synchronization error.
See the admin service's `DATABASE_SYNC.md` for configuration and recovery.

Status and server-awareness views include the AI service. Commits includes its
repository filter; labels are registered in AdminText.

This folder contains the page components and feature-specific helpers rendered
inside the admin section. `src/pages/Admin.jsx` owns sidebar navigation and
selects one of these components for the right pane. User-visible text is
registered in `src/text/AdminText.jsx`; persistent admin settings are defined
in `src/settings/AdminSettings.jsx`.

- `AdminOverview.jsx` renders the admin overview documentation browser shell.
  Its tree and Markdown lookup are intentionally empty until the documentation
  content source and data structure are defined.
- `AdminServers.jsx` renders the server-awareness documentation view, polls the
  main server health endpoint every five seconds, and substitutes runtime
  values, including its administrator-assigned `server_name`, into
  `AdminServers.md` and the “this server” tree entry. A 35px controls row below
  the unchanged page title can capture an absolute HTTP(S) URL using `CoolInputText`; confirmed
  URLs are normalized, de-duplicated, and saved in the browser-local
  `admin/server_address_book` setting as `{ urls: string[] }`. The list is
  restored when the page loads, and each saved address appears alongside
  “this server” in the tree. Saved servers are queried without browser credentials
  at `/healthz`, falling back to `/api/main/healthz` for nginx deployments. Each
  attempt has a four-second timeout; successful routes are remembered for later
  five-second refreshes. Overlapping refresh cycles are skipped.
  Their names and health remain live page state; only URLs are stored. The
  address book is local to the browser and is not shared with other servers.
- `AdminServersUtils.js` normalizes server base URLs, reads URL-only address
  books, merges valid unique addresses, clears draft state without changing
  saved history when entry is cancelled, and validates health contract version
  1 responses. It performs no network requests itself.
- `AdminServers.md` is the offline Markdown presentation template for the
  selected Fracto main server and its five dependent service health indicators.
  The React heading composition supplies editable title and role controls.
  The service checks describe dependencies of this main server, not additional
  Fracto main servers. `{{text.*}}` placeholders resolve through `AppText` for
  translatable labels and explanatory copy; `{{server.*}}` and `{{health.*}}`
  placeholders resolve to escaped runtime values before Markdown rendering.
  Tree entries are nested under a non-displayed root item because `CoolTree`
  renders the root item's children as rows; both the local server and saved
  remote addresses appear there.
- `AdminServersTemplate.js` substitutes escaped runtime values into the Markdown
  template. Valid HTTP(S) public addresses use explicit links with a normalized
  destination and an independently escaped label. This prevents GFM automatic
  link detection from including Markdown escape backslashes in IP addresses or
  URL paths. Stored address-book URLs and health requests remain unescaped.
- `AdminReference.jsx` presents the repository Markdown browser and manages
  its document selection and expanded-folder state.
- `AdminReferenceTree.js` builds the reference folder/document tree and
  restores a saved selection.
- `AdminCommits.jsx` displays repository commit history and revision details.
- `AdminCommitTimeline.js` provides commit timeline presentation helpers.
- `AdminSocial.jsx` presents social publishing documents and refresh status.
- `AdminSettings.jsx` displays and edits administrative configuration.
- `AdminStatus.jsx` displays service health, readiness, and build revision
  information.
- `AdminLogs.jsx` presents server log records and timestamp controls.
- `AdminQueries.jsx` displays administrative query and diagnostic results.
- `AdminAccounts.jsx` loads user records from the administrator-only
  `AdminBackend.users()` endpoint and displays every returned row and field in
  a scrollable table, with loading, empty, and error states. The current server
  endpoint caps a response at 1,000 users; filtering and column selection are
  not implemented.

## Server titles

The edit-title control beside the large server heading changes a browser-local
label for the selected server, including “this server”. Confirm with Enter or
the checkmark; Escape or the cancel button discards the edit. Saving an empty
title restores the live server-name/hostname fallback. Labels appear in both
the heading and tree and survive health refreshes and page reloads.
`AdminServerTitle.jsx` owns the transient editor; `AdminServerTitles.js` handles
label lookup and replacement. The persistent `admin/server_titles` object keys
remote labels by normalized URL and the local label by `this-server`. This is
separate from the URL-only address book; it does not rename the remote server
or alter connection URLs.

The shared text input preserves intentionally empty edits (using nullish rather
than truthy fallback), so clearing a title is possible without restoring the
previous text before confirmation. The heading renderer keeps a stable component
identity so the five-second health poll does not remount the active editor.

Server tree rows display a green check before the title for ready/healthy
responses and a red cross for unavailable, pending, or unhealthy responses,
including the local server. The former status-word suffix is removed. Tooltips
and accessible labels retain the detailed status, while a plain-text node label
preserves searching and sorting independently of the decorated title.

## Server roles

The role row beneath the large heading has its own edit control. Enter or the
checkmark saves; Escape or cancel discards; an empty role restores the localized
“Fracto main server” default. `AdminServerRole.jsx` owns the transient editor,
which stays mounted during polling and resets when selection changes. Roles
persist separately from titles in browser-local `admin/server_roles`, using
the same normalized URL / `this-server` keys. The role row is rendered by the
React heading composition rather than the Markdown template, so edits remain
plain text and cannot change Markdown structure. These labels do not change
remote server configuration or permissions.

## Relative timestamps

Started and health-checked values use live relative times through the existing
`react-time-ago` control. Hover shows the full date and time in the browser
locale/time zone. `AdminServerTimes.js` derives ISO values from the health check
time and reported uptime; missing/invalid values remain unavailable. The template
encodes valid dates as internal timestamp markers, and `AdminServerTime.jsx`
converts those markers to relative-time elements while preserving normal public
address links. No extra polling is needed for the relative text to update.

Title and role edit actions use the shared `CoolEditLink` pencil icon, with no
button background or border. Localized hover titles and accessible labels
identify each action; native button semantics preserve keyboard activation.

Uptime uses the largest applicable unit (seconds, minutes, hours, or days),
localized with `Intl.NumberFormat` and at most one decimal place. Missing or
invalid uptime remains unavailable instead of implying zero seconds.

## Client-session list

Each selected server has an `AdminServerClients` table below its details, loaded
only for that selection and refreshed every five seconds or manually. The main
server exposes `/clients`; nginx UI origins use `/api/main/clients`. The route
requires administrator access, except for the existing explicit auth-disabled
lab read-only bypass. Remote discovery is credential-free; protected remote
lists must be viewed on the remote server itself. Health availability does not
imply access to client information. Older remote installations must deploy the
new endpoint. No session cookies or bearer credentials are sent to saved URLs.

Rows show user, role, browser user agent, session creation, last authenticated
activity and expiry. Times use relative display with full hover dates. These
are unexpired login sessions, not online-presence or tab counts. Auth-disabled
anonymous browsers do not create rows. Logout, expiration or restart removes
sessions; no session tokens, emails or provider identities are returned.

All admin Markdown panels use `utils/ui/MarkdownDocument.jsx`, which centralizes
parsing and the original reference typography. Reference and overview use its
default renderers. Servers retain custom title/timestamp renderers; social retains
its custom document wrapper, link interactions and trusted raw-HTML media markup.
Feature panels own scrolling and layout rather than duplicating Markdown styling.

- `AdminChat.jsx` embeds assistant-ui with text/file chat through the administrator bridge, bounded recent history, incremental Markdown responses, errors and cancellation. Conversations are not persisted. `chat_attachments.js` reads up to four UTF-8 TXT, Markdown, JSON or CSV attachments locally, with a 4096-byte per-file limit, strict UTF-8/binary checks and JSON validation. Names and extracted text are included once in user-message context; raw files are never uploaded or saved. `chat_messages.js` fits recent messages into the existing 8192-byte/count limits without truncating the latest input or file text. The composer blocks oversized combined drafts while preserving them for editing. PDFs, images and richer document extraction remain unsupported.

## Operator copy status

The Meshes page reads local outgoing delivery statistics every ten seconds
independently of the level editor. Check both hosts for a two-way comparison.
Pending includes transfers in progress. The last failure is historical and
includes a tile, level, time and suggested action. Use pending and retry
counts to tell whether copies still need attention.

## Automatic mesh sharing

AdminServers mounts AdminMeshSharing once for the selected remote server.
In paired v3 operator mode this is a read-only comparison of the two directions.
Use This server → Meshes → Outgoing mesh copies on each sender to adjust
meshes per batch and parallel batches independently. The replication save
does not change levels. Polling preserves a draft and warns about stale edits.
Discard edits to load the current settings. Older servers without tuning
support continue to show their existing status.

For legacy sharing, the permissions form remains available.
The panel saves only local permissions and polls both senders every ten seconds.
The monitor shows the saved configuration while a draft is being edited. An
external settings change requires discarding the stale draft before saving.
If the remote is offline, local controls remain available. The server-side
operator guide is in the admin service's MESH_SYNC.md.

Reconciliation rows show each sender's last completed pass, cumulative checks,
repairs queued, failed requests and latest failure. Queued repairs can still be
waiting for delivery. Check pending transfers and conflicts for current work.

Mesh sharing and level assignment use meshAccessError.js to distinguish
origin configuration, missing login, insufficient privileges, assignment
conflicts and peer token errors. A remote status denial is shown beside the
monitor without clearing the local configuration. Lab sync can use the
configured secondary LAN origin while mesh workers stay on the HTTPS UI.

When a saved remote health request fails, the bottom of its panel offers
**delete server**. Confirmation removes the address, title and role from this
browser and selects This server. It leaves trusted peer settings and remote
data unchanged. A reachable server with degraded services remains listed.

Add server rejects the current hostname across protocols and ports, and
other addresses that return the same live startup ID. Offline remotes can
still be saved. A previously saved self-entry displays a warning and the
confirmed delete action instead of remote management controls.

`AdminMeshLevels.jsx` edits only This server's durable production level list. Remote entries are read-only with a link to their own UI. The panel polls server state, preserves unsaved drafts and shows peer reachability and saved versus active levels. It does not use browser settings as production policy or filter ownership members by transfer health.

Peer level summaries display legacy unrestricted assignments as all levels and unverified state as unknown. A missing peer-policy route is reported as an upgrade requirement after an authenticated read-only legacy probe.

`AdminMeshOnboarding.jsx` appears only on the local server mesh panel. It owns invitation/join/approval requests and polling independently, displays the stable identity for comparison, and shows held/recovery states. New machines remain unassigned. One-use codes are shown once; peer credentials never enter UI state. Level editing is disabled during membership coordination.

Telemetry profiling is demand-gated: three admitted viewers per server, fixed
60-second memory history, and no capture while all views are closed. Hidden,
inactive and paused UI views close immediately; overview/trace handoff keeps one
viewer identity. Private short leases and worker shared flags stop stale capture;
late records from older windows cannot appear as current activity. Readiness and
incomplete trace boundaries remain explicit. See root ADR-0019/runtime docs.
