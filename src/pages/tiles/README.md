# Tiles pages

`TilesOverview`, `TilesSettings`, `TilesStatus`, and `TilesLogs` provide tile
service information and configuration. `TilesInspector` inspects cached tile
data, and `TilesTest` hosts tile benchmarks and animation tests.

`TilesGenerator` combines the navigator, coverage controls, generation operations,
and queued automation. Its operation components live in `generator/`.

`TilesTransform` is the mesh transforms page, selected by **transform** in
the Tiles sidebar. It composes the same navigator field, legend, history, and
splitters as Generate, with independent persisted frame and splitter settings
under `tiles_transform/`. The title uses the shared operator/automation/manager
selector with its own `tiles_transform` mode namespace. Modes are selectable
and persisted. Manual transform jobs run in operator mode. The right content area shows
the mesh availability heat map in every mode, without a separate panel heading.

`MeshHeatMap` owns requests, cancellation, inventory polling and selected levels;
`MeshHeatMapView` owns canvas presentation and statuses. `MeshCoverageTable`
uses the same `CoolTable` and shade rendering as Generate, positioned to the
right of the heat map. Its columns are shade, level, tile count, mesh count,
and can do. Positive can-do counts open a transform operation panel. Can do is the exact
indexed tile count minus ready mesh count at that level. Levels with tiles but
no meshes remain visible; mirrored placement never doubles the file counts.
Rows are ordered by level and stop after including the first row whose can do
exceeds 50,000. Exactly 50,000 does not trigger the cutoff; each new region or
inventory response recalculates it.
The table has no checkbox selection column.
Narrow panes can scroll horizontally to retain the side-by-side layout.
Status messages appear below the map. Loading uses an indeterminate
progress bar matching the displayed map width, with an accessible label instead
of visible loading text.
The page owns right-panel geometry and subscribes to its navigator
splitter so the heat map resizes with the panel. Its frame and splitter keys
remain independent from Generate.

Navigation/size changes request `/mesh_heat_map_buffer`; changes to transient
render metadata do not. The map queries `/mesh_inventory` every five seconds
and refreshes a stationary view when inventory epoch, namespace or revision
changes. Epochs survive ordinary restarts and change when an index is rebuilt
without a valid snapshot, avoiding a missed refresh if the counter repeats. Old responses
are ignored, replaced requests are aborted, and requests time out after 20
seconds. Polling, timers and requests stop when the page unmounts. Failures show
a retry action and can recover on the next inventory poll.

The canvas uses the existing level palette, with level 0 painted as the neutral
uncovered background. The table shows canonical numerical tile and ready mesh counts;
mirrored coverage does not double the count. Sampling fits the available panel
and navigator dimensions within endpoint pixel limits. No mesh files or numerical
tiles are fetched for the heat-map panel itself.

`MeshTransformOperations` captures the clicked count, level and navigator region.
Its heading is `transforming {count} tiles of level {level}`. Start explicitly
submits the selection, polls progress, and refreshes mesh coverage on completion.
Stop preserves published meshes; Resume submits the remaining count. Switching
away from operator mode stops the manual job. Navigation during a job retains
the captured region. Leaving the page stops polling but leaves the server job
running; returning users can select the remaining can-do count. Stale counts
receive HTTP 409 and require a refreshed selection. The view owns presentation
and AppText supplies all operation labels.

Each page owns its state and cleans up its subscriptions and timers when the
Tiles sidebar switches pages. `TilesUtils` contains shared tile-page helpers.

MeshTilePreview displays two 300px square canvases beneath the operation heading, using the shared TILE_RENDER_WIDTH_PX constant and Generate’s one-rem gap. It follows the latest successfully published tile sampled by job polling and retains the last preview after completion. Both canvases use the stored raw pattern/iteration data and the standard palette renderer; the right canvas displays the actual cached positions/UVs/triangles. Relief defaults to captured navigator scope / 25, with a local 0–200% height control, and mouse orbit/zoom. Preview requests are bounded, aborted on replacement/unmount, and isolated from construction errors. WebGL failure leaves the 2D view and job controls available. MeshTilePreviewData owns decompression/palette/height conversion; MeshTilePreviewScene owns demand rendering and GPU disposal. This stored preview does not rebuild meshes. In client mode the browser worker instead supplies the numerical tile and generated geometry directly to the preview.

The paired preview is lazy-loaded when an operation begins, keeping Three.js out of initial page loading. Live verification completed all 47 level-4 tiles in the default region and confirmed the local height control changes the mesh relief.

While a transform is starting, queued, running or stopping, MeshHeatMap freezes its coverage image, counts and map parameters. Inventory polling and map refreshes pause, including navigator changes; in-flight responses are aborted and ignored. Terminal job notifications refresh the latest navigator region and resume ordinary polling. Tile/mesh previews and job progress continue independently.

The preview status row always reserves one line, so waiting/loading messages cannot move the height control or operation progress. After the first tile is visible, routine per-tile loading text is suppressed while the existing canvases remain displayed; actual preview failures still appear in the reserved status row.

## Mesh failure review

MeshHeatMapView keeps client mode and heat map mounted while the failures
tab is selected. MeshFailureRegistry loads only the current 25-row page,
refreshes every ten seconds and cancels polling when hidden. Inspect shows
the last diagnostic, timestamps and job ID. The browser's Failures statistic
counts transient attempts too. The registry shows terminal tile failures and
legacy holds from this server across browsers.

Retry all covers open build failures on assigned levels across every page.
The button count excludes legacy holds. Use individual retry after legacy
review makes a tile eligible. If another process repaired the tile, retry
checks the ready file for reuse. Dismiss hides an open record. Select Dismissed
and Reopen to restore it. Resolved records remain available for inspection.

Browser mesh generation works on plain HTTP lab origins. `MeshBrowser.worker.js`
uses the existing browser SHA-256 library and the SDK geometry/packing path, so
it does not depend on secure-context Web Crypto. `MeshBrowserSupport.js` checks
worker, gzip and timeout capabilities. Server authorization, assigned levels,
leases and source validation still control all accepted work.

Pipelined v3 clients send optional rounded millisecond samples on the existing
result PUT. `browser_source_ms` measures source retrieval, `browser_build_ms`
measures computation inside the worker, and `browser_previous_wait_ms` measures
the remaining wait for the prior upload after this build. `browser_result_ack_ms`
includes transfer, retries and server processing through receipt validation.
It travels on the next same-level PUT, so the final receipt may have no sample.
These stages overlap across tiles. Avoid adding them to estimate cycle time.

Mesh generators wait for fair server admission instead of racing for browser
slots. The panel shows queued browsers separately from working leases. A queued
HTTP response reconnects promptly with the same worker ID; pause/stop aborts an
outstanding claim immediately. Existing tile builds still drain on pause. Per-tab
rates remain that browser's contribution, including time sharing server capacity;
adding clients does not promise unlimited aggregate CPU or disk throughput.

## Operator mesh blocks

MeshBlocks.js owns the Automate block lease, source prefetch, grouped uploads and completion cursor. Pause drains accepted work. Stop returns unused reservations. Open with ?singleMesh to compare the individual path. Existing previews use worker geometry in both modes.

## Live tile inspection

Windowed production previews use MeshPreviewQueue for both individual and block builds. Each completed worker result supplies a matching texture and terrain, always shown together. Tiles are built in quick bursts with waits for source pages between them, so the queue is a spool: it measures the rate over whole cycles of the last two minutes, waits included, and deals the tiles out evenly at that rate. Until there is a cycle to measure it assumes the tab's share of the server's rate, else one tile in 2 s. It slows a little before it runs dry and speeds up when more than a burst waits.

No tile stays for less than the time set under the preview (0.5 to 5 s, 1 s by default, kept per browser). When production is faster, tiles are left out at even distances, so the display keeps up; the line under the preview says how many tiles one stands for and how far behind production it is. A tile that waited over a minute is skipped, and at most 240 wait while a tab is hidden. After eight queued geometries it retains compressed results and decodes them locally when displayed. Uploads and new work never wait for the display. Pause lets the spool finish. Stop or leaving the page cancels it.

## T1–T4 operator mesh production

MeshBlocks requests v3-blocks-2. A bulk offer allows two pages of read-ahead and batches up to 32 results within 8 MiB. The worker still emits each paired preview. A four-second partial-group flush runs independently of rendering. Without a bulk offer the tab uses the earlier block sizes. In bulk mode a second worker takes the first look at stored tiles nobody has read, checks them and returns their digests to the tiles server.
