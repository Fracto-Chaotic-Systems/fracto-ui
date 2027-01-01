# Mesh flight

**Games → Flight plans** opens the live v3 renderer. Games → Play keeps its original ray-traced view. The flight controls, flight state, autopilot and atmosphere settings are shared. The test page makes read-only terrain requests to the selected tiles service. It never claims work or changes mesh production.

Flight Plans defaults to the configured tiles backend. At http://localhost:3106/games
the localhost option uses the development tiles service on port 3104.
The two lab options remain available for read-only testing.
The drawer remembers the selected server in this browser under
`games/flight_mesh_server`. Missing or invalid preferences use localhost.

If Windows bind-mounted changes are visible in the container but Vite still serves a stale module, refresh the Vite configuration from the container with `docker exec -w /app/servers/fracto-ui fracto-fracto-dev-1 touch vite.config.js`, then reload the page.

## Flying

Open the gear in the upper right to change terrain settings or switch to full screen.
Only the simulator fills the screen. The controller, upper-left telemetry and
settings drawer remain available. Use the switch again or press Escape to
return to the destination list without restarting the flight.

- **Triangle budget** ranges from 500,000 to 2,000,000 (default). Each torch route has a fixed layout per budget. Pending or missing tiles expose the reference grid and have no sampled surface. Manual flight retains adaptive detail and parent fallback.
- **Beneath** raises low-iteration colored patterns and lowers low-iteration grey escape regions. They meet at half the peak height. **Topside** reverses the mapping. The peak horizon control sets `k = 1 + 2 tan(angle)` with an eye height of 1. Side, angle and both relief sliders persist locally. A fresh session starts at −12° so the opening plateau stays below the eye. Positive settings may put the eye inside the surface. Collision response remains future work.
- **Grey relief** and **Pattern relief** independently scale the distance from the coast. At 0% that region is flat at the coast, 100% keeps the original shape and 200% doubles its extent. Topside reverses direction while each slider stays attached to its color class. The sliders update shader uniforms and contact heights without rebuilding the mesh.
- Expand the frame rate in the upper left to see diagnostics. The overlay includes level mix, first terrain draw in milliseconds, root gaps, failed downloads, raw min/max height, sampled elevation under the eye, frame and CPU time, draw calls and triangles. Retry failed files in place. A source identity change reloads the view.

## Local performance sample

Select **localhost**, then **Torch 1 / World 4 / W4-F1b**. The development
inventory contains 20 level 3 roots and the 55 level 10 route files.
Other destinations have limited detail. Browser caching applies to all
hosts. Use the tiles service benchmark for uncached HTTP timings.

### Browser loading benchmark

Run `npm run benchmark:mesh-loading -- 5` in `servers/fracto-ui` with the
sample available on port 3104. Each pair starts a fresh headless browser
profile, then reloads the page on the same origin. This preserves IndexedDB
while recreating the scene, GPU resources and workers. Both runs fetch plans
directly from the tiles service with HTTP caching disabled. The server and OS
file caches are left alone. Browser startup and script loading are excluded.

The clock starts when the autopilot selects W4-F1b. The 960×540 scene uses
automatic detail, the largest triangle budget and 25% haze.

- `planReady` records the first frame with a route manifest.
- `manifestMs` records when a saved or freshly validated layout becomes available.
  `validationMs` records completion of the first live check. A cached start can
  draw terrain while that request is still in flight.
  `firstRequestMs` and `firstBodyMs` are elapsed times to the first file request
  and first completed body. Both are null when the browser serves every file.
  `emptyCacheConfirmed` indicates that the initial queue could skip probes.
- `firstTerrain` and `firstLevel10` record the first render submissions with
  visible terrain and level 10 detail respectively. GPU completion is asynchronous.
- `routeReady` ends when the main thread receives the last of 55 decoded route
  meshes. `allDecoded` includes the 20 level 3 roots. `queueDrained` also waits
  for the staging queue to empty. `layoutReady` measures time until the entire
  layout is resident. Offscreen geometry can reach the GPU on its first draw.
- `downloadSpanMs` spans the first file request through the last response body.
  Average worker times cover IndexedDB hits, decode with integrity checks,
  and relief and color preparation. Geometry and texture submission use the
  stream's recent CPU averages. These stages overlap across workers and frames.

The flight decoder verifies each compressed file against its plan digest.
The benchmark checks the sorted tile codes and digests against the original
75-file sample. It requires 8,314,682 downloaded bytes on a cold run and
75 verified cache hits on a warm run. After timing, it advances the autopilot
through a full lap, allowing terrain selection at 96 positions. Any additional
mesh download fails the run. This accelerated check does not measure frame rate.

### W4-F1b baseline, 2026-12-30

Five cold and warm pairs on the local tiles server (port 3104), headless
Chrome 158, Intel Arc 140V, 960 × 540, four workers. Times are medians in ms.

| Milestone | Cold | Warm |
| --- | ---: | ---: |
| First level 10 draw submitted | 558 | 369 |
| All 55 route meshes ready | 1,214 | 1,133 |
| All 75 meshes decoded | 1,408 | 1,618 |
| Staging queue empty | 1,438 | 2,056 |

Route readiness ranged from 776 to 1,351 ms cold and 472 to 1,192 ms warm.
All warm runs served all 75 meshes from IndexedDB. All ten additional laps
required zero mesh downloads. Warm runs finished decoding later in three
pairs. The median of the per-run mean decode and verification times rose
from 16.4 to 35.6 ms per mesh.

### Prepared terrain and bounded decoding, 2026-12-30

Five more pairs with the same files, browser, hardware and settings.
Median times in ms include the prepared cache read and verification
on a hit. The worker decode timer excludes waiting for its turn.

| Milestone | Cold | Warm |
| --- | ---: | ---: |
| First terrain draw submitted | 337 | 113 |
| First level 10 draw submitted | 374 | 113 |
| All 55 route meshes ready | 1,105 | 265 |
| All 75 meshes ready | 1,304 | 286 |
| Staging queue empty | 1,307 | 288 |

Route readiness ranged from 961 to 1,655 ms cold and 156 to 411 ms warm.
All five warm runs reused all 75 prepared entries without any mesh downloads.
All ten additional laps used zero extra downloads. These measurements cover
initial loading and lap coverage. They do not establish frame rate.

## Initial terrain delivery

On startup the stream requests inventory, both world plans and the selected
destination window concurrently. A newer world plan triggers a fresh inventory
check. An older destination window is requested again against the validated
catalog. The initial camera view can start downloads immediately after validation.
The stream checks IndexedDB occupancy in parallel. Only a confirmed empty store
allows skipping the first probe for each code in the initial queue. Retries,
later destinations and uncertain storage state use normal cache probes.
The limit remains four concurrent downloads. Where supported, an IndexedDB
database listing avoids opening a new database to count zero files. While
the first destination request is pending, the renderer gives it up to 50 ms
before submitting the initial fallback grid. This keeps first-time shader
compilation from blocking plan processing. A running scene never pauses.

### Cold startup comparison

Six alternating pairs of new Chrome profiles compared sequential world,
inventory and destination reads with the optimized startup on the same 75
files. The control also disabled the early view, empty-cache shortcut and
initial grid delay. This comparison ended at queue drain. The full benchmark
separately checks persistence and lap coverage. Median elapsed times in ms
include all startup work after destination selection.

| Milestone | Sequential | Optimized |
| --- | ---: | ---: |
| Validated manifest | 171 | 47 |
| First file requested | 203 | 60 |
| First response body complete | 226 | 87 |
| First terrain draw submitted | 332 | 216 |
| All 55 route meshes ready | 928 | 916 |
| All 75 meshes ready | 1,193 | 1,072 |

The final five full W4-F1b pairs measured median validation at 70 ms cold
and 44 ms warm. The first cold request started at 72 ms and its first
completed response arrived at 112 ms. First level 10 draw took 217 ms
cold (156–328 ms) and 91 ms warm. All 55 route files were ready at
1,002 ms cold and 238 ms warm. All 75 files were ready at 1,240 ms cold
and 266 ms warm. Each warm run had 75 prepared hits and all ten extra
laps required zero mesh downloads. Use the alternating comparison above
to estimate startup savings because machine load varied across runs.

## Browser mesh cache

`MeshFlightCache.js` keeps up to 512 compressed files of at most 1 MiB each in
IndexedDB (`fracto-flight-meshes`). The decode worker reads by namespace, profile
version, code and file digest. Unrelated inventory revisions leave hits usable.
Live plans still decide which files are current. Every hit checks the
compressed digest. Bad compressed entries are removed and fetched again.
An access index evicts the least recently used file. Storage is optional and
browser site-data clearing removes the cache. Expanded telemetry counts validated
persistent hits and network mesh reads for this stream. GPU reuse and plan
requests do not increment those counters.

On localhost and HTTPS with Web Crypto, a second IndexedDB store keeps up
to 208 prepared meshes of at most 1 MiB each and evicts the oldest writes.
This additional space is separate from the compressed MB counter.
`MeshFlightPrepared.js` stores elevation and coast masks for both grids,
validity, pixels and metadata. SHA-256 covers those bytes, the source key
and the preparation revision. Bump that revision when changing stride,
relief or pixel generation. Missing, stale or damaged entries rebuild from
the verified compressed file. Plain HTTP without Web Crypto uses only the
compressed cache. GPU objects always remain local to the scene.

Expand frames/s to see the following measurements.

- Hit percentage uses verified cache hits and network attempts. Tracked MB counts compressed bytes with size metadata, refreshed every five seconds. Older entries acquire sizes when reused.
- Download duration covers the complete file request. Throughput divides successful bytes by elapsed time with any active downloads, including overlapping transfers only once.
- Timings average the last 32 samples per stage. Decode includes verification and inflation. Relief includes both grids and colors. Geometry and texture submission measure CPU time. The GPU may finish later.
- Pending counts show cache probes (including hit decoding), misses awaiting download, active transfers, network decodes and staged files. Route ETA extrapolates from newly decoded route files since plan arrival. It stays blank until progress or if a route file failed.

### Lab observations, 2026-12-30

Read-only GETs for v3 mesh 013 (25,059 bytes) on .98 and .182 took 1.9 to 14.2 seconds to headers in repeated sequential tests. Body transfer took 3 to 40 ms. A separate paired run saw 33 ms on .98 for the same file. Simultaneous greeting and inventory requests sometimes waited over a second, but also returned in 81 and 131 ms while the mesh took 6.9 seconds on .182.

Both services reported active production and bidirectional replication with at least 10,001 pending outbox entries each (the counter cap). Timer lag samples reached 649 ms on .98 and 525 ms on .182. At the time of these measurements, the server inflated each file and checked its metadata, digest and validation receipt. Local SDK inflation took 8 to 26 ms across 12 trials. The current Mesh v3 server verifies the compressed digest and receipt and sends the gzip bytes directly. The historical lab measurements do not isolate filesystem, scheduling and validation delays.

## Destination detail

`FlightManifests.json` stores all 158 torch routes. Generate it with
`npm run generate:flight-manifests`. Each entry includes the core, octave,
magnitude, native level, server query and ordered layers of
`[short_code, first_visible_sample]`. The generator simulates 96 samples
at 960 × 540 with default haze. A value of −1 denotes a margin tile outside
the sampled view. Removing the last digit gives a tile's parent.
Both hemispheres share the stored file. A change to the orbit coordinates
or magnitude falls back to live sampling until regeneration.

### Fixed layout and cached startup

A torch flight requests the same codes for the entire loop. The queue
prioritizes the finest level and preserves the generated first-view order
within each level. Availability is intersected with live Mesh v3 records. W7-N1a keeps
all 83 level 9 corridor tiles, 23 level 8 parents and eight level 7 parents
plus scenery. **Route meshes ready** counts only the fine corridor.

The parent index array reserves each tile's footprint before loading starts.
For example, W6-N1a starts with its 53 level 9 tiles. Each can draw as it
arrives. Lower levels draw only outside reserved areas once the available
route files have loaded or failed. Failed tiles leave holes through retries.
Telemetry can then include lower levels for scenery. Fully covered tiles stay in
memory without drawing. More than twelve rectangles on a single ancestor
use a 128 × 128 coverage mask for exact clipping through level 10.
The renderer installs the complete set, including offscreen geometry,
with up to eight installs per frame within an estimated 6 ms CPU budget.
When settled, only frustum and haze culling change with the camera. The
frame-time governor and dynamic tile traversal resume in manual flight.

Each triangle budget has a fixed geometry stride per level, a sampled peak
and estimated GPU bytes for elevation, mirrored indices and mipmapped
textures. The estimates assume the generated 960 × 540 view, default haze,
normal orientation and all planned files. Other aspect ratios, manual
camera movements or relief extremes can exceed the estimated peak.
Texture resolution stays unchanged across budgets.

The first validated visit saves the layout identity and file digests in
IndexedDB by tiles source and destination. On a repeat visit the browser
immediately probes those files while requesting current manifests.
Cache misses wait for validation. Unchanged geometry stays installed.
If a file changes, its replacement must pass the usual checks before
it takes the old tile's place. Failed validation leaves cached terrain
usable with the retry control available. Switching destinations cancels
outstanding work. A timed-out or disconnected transfer gets one retry.


### Fixed layout measurements, 2026-12-31

Headless Chrome at 960 × 540 and a two-million-triangle budget measured
time from selection to first draw submission and full layout residency.

| Source | Files | First cold | First warm | Resident cold | Resident warm |
| --- | ---: | ---: | ---: | ---: | ---: |
| W4-F1b, local 3104, median of five pairs | 75 | 201 ms | 79 ms | 1.274 s | 412 ms |
| W7-N1a, 10.0.0.98, one completed pair | 152 | 8.064 s | 119 ms | 371.55 s | 1.290 s |

The local median includes one slow cold start with 26.49 s spent waiting
for the manifest. A previous lab attempt stopped on a transfer error.
The completed pair had no transfer errors. Its cold plan took 242 ms to
adopt. The original lab timing field for cold validation included later
inventory polls. The benchmark now preserves the first validation time.
The warm lab run adopted its saved plan in 42 ms, drew level 9 before
the 6.21 s server check finished and decoded all 114 corridor files in
1.11 s. All six warm runs used prepared data for every file.

Every measured lap retained geometry and clipping at all 96 samples
with zero additional file reads. Levels 7, 8 and 9 were visible at all
96 lab samples. The highest observed draw was 1,622,018 triangles locally
and 1,212,418 on the lab flight.

### Progressive loading measurements, 2026-12-31

Five isolated pairs on port 3104 used the original W4-F1b sample.
Median first level 10 draw was 274 ms cold and 109 ms warm. The 55
route files were ready at 923 and 422 ms. All 75 files were ready at
1,086 and 456 ms. All warm runs reused all 75 prepared entries. No lap
downloaded additional meshes. This fixture contains no intermediate levels.

One W7-N1a pair on 10.0.0.98 used `npm run benchmark:mesh-loading -- 1 98`.
Times below are seconds from selection. Layer readiness means every file
in that layer has decoded. This test does not wait for unrelated scenery.

| Milestone | Cold | Warm |
| --- | ---: | ---: |
| Fine manifest validated | 0.24 | 4.97 |
| First terrain submitted | 28.91 | 5.05 |
| All 8 level 7 files | 47.20 | 5.32 |
| All 23 level 8 files | 136.67 | 5.46 |
| All 114 planned files, including 83 level 9 | 260.34 | 5.70 |

Levels 7, 8 and 9 appeared in all 96 sampled views on both laps.
The cold route transferred 31,735,599 bytes. The warm route reused all
114 prepared entries. The warm stream started ten other scenery requests.
The first cold response body arrived after 21.49 seconds. These live
timings depend on server load and measure a different sample from W4-F1b.

## Adaptive rendering in manual flight

`MeshFlightSelection.js` requests two whole-world `mesh_terrain` plans (2048 and 4096) and checks their epoch, namespace and profile against `mesh_inventory`. V3 allows newer inventory revisions during production. Each download uses namespace and profile, then the worker verifies the planned file digest and tile identity. A revision change rechecks the level 3–5 catalog and retains the scene when those files are unchanged. Both plans include child quartets. For levels 6–10 the selector requests local 4×4 parent blocks with child quartets, with two plans in flight and 256 cached blocks. It checks the camera frustum and haze distance and uses projected grid spacing with 1.05 and 0.85 pixel thresholds. The selector runs at most ten times a second on movement, setting changes or file arrivals.

`MeshFlightStream.js` allows up to 16 cache probes independently of four downloads, cancels obsolete work and allows 176 non-root files alongside the roots. Each of two to four workers runs one decode or prepared mesh read at a time. Offscreen roots and future route meshes bypass the GPU queue until needed. The renderer admits up to three visible installs per frame within an estimated 2 ms budget. An individual install can exceed that budget. Slow frames or reduced detail limit installs to one every 50 ms. Both hemisphere placements share elevation and texture data.

`MeshFlightTerrain.js` uses the SDK validity-aware topology and the same triangles for height queries. Full detail uses stride 4 at levels 3 and 4 and stride 2 at levels 5–9, with native stride 1 at level 10. A fixed scale keeps the coast stable as the visible tiles change. World endpoints use double precision relative to the eye, divided by flight altitude. East is positive X and north is negative Z. The renderer uses mipmaps and squared-distance haze. Mixed-level edges are not welded. Stored tones can change across tile boundaries.

## Frame-time governor for manual flight

The overlay shows the source levels and current geometry setting. **Full** draws 65×65 grids on levels 3–4 and 129×129 on levels 5–9 and 257×257 at level 10. **Near** drops levels 3–4 to 33×33 and retains full grids at level 5 and above. **Base** doubles each stride and raises the automatic refinement threshold by 50%. Canvas resolution and texture sampling stay unchanged.

The governor targets 60 FPS. Two consecutive half-second windows averaging over 18 ms per frame drop one step. Six windows at or below 17 ms restore one step. If a promotion fails within five seconds, the next recovery wait doubles up to 24 seconds. Hidden or inactive views and gaps of one second or longer reset timing. Only visible terrain counts.

Both grids are prepared during initial decode and share the texture. A separate elevation array and coastline mask for the fallback cost about 260 KiB of CPU memory per cached file, plus topology and any GPU uploads. A selection change swaps the active geometry and contact topology together across both hemispheres. A grid change alone does not require new mesh reads.

## Coastline relief

The worker classifies each draw triangle from all valid native samples in its footprint, including negative pattern codes other than the invalid sentinel. A mixed triangle lies at half height. The distance from that height is half the square of one minus the stored normalized log height, eased to zero over four grid intervals near the shore. This deliberately flattens features narrower than a triangle. The texture, v3 files and validity mask stay unchanged.

The east and south edges lack a separate row of pattern data. When same-level neighbors arrive, the renderer combines edge classifications and uses the smaller relief magnitude at shared vertices. The mirrored placement and contact queries use the same elevation buffer. The worker does the interior work once per file, with no extra draw calls or per-frame shoreline scan.

## Verification

Run `npm run test:mesh-flight` and `npm run test:simulator` from the UI checkout.

For a live comparison run `npm run benchmark:mesh-flight -- 98`, open the printed loopback URL in a WebGL2 browser, and keep it in the foreground. Stop with Ctrl+C and repeat with `182`. The test uses the installed meshes through a read-only proxy, checks L3, L4 and adaptive selection, then flies a 12-second low figure eight. The 960×540 canvas excludes dashboard rendering. It records first draw separately from the timed circuit, including frames over 100 ms, and checks the two relief samples. Use the same device, browser and screen settings for both origins. See the A3 results in the root `docs/mesh-automatic-production.md`.
