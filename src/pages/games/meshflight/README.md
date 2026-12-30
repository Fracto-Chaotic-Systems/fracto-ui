# Mesh flight

**Games → Test** opens the live v2/v3 renderer. Games → Play keeps its original ray-traced view. The flight controls, flight state, autopilot, instrument panel and atmosphere settings are shared. The test page makes read-only terrain requests to the selected tiles service. It never claims work or changes mesh production.

On Fracto-4, `http://localhost:3106/games` uses the local v1 tiles service for other views. Feature Tests defaults to read-only mesh GETs from .98. Use the source menu to switch to .182, or choose localhost once port 3104 serves a compact v2 or v3 store. No cookies or authorization headers go to either lab origin. Deployed pages and other UI ports keep using the configured tiles backend.

If Windows bind-mounted changes are visible in the container but Vite still serves a stale module, refresh the Vite configuration from the container with `docker exec -w /app/servers/fracto-ui fracto-fracto-dev-1 touch vite.config.js`, then reload the page.

## Flying

- **Triangle budget** ranges from 500,000 to 2,000,000 (default). The selector spends the budget on the largest projected grid intervals first. It counts both hemispheres and the two reference-grid triangles. Flying closer reveals up to level 10 on v3. Missing children, damaged files and incomplete downloads leave the parent in place. Missing roots and holes reveal the reference grid and have no sampled surface.
- **Beneath** raises low-iteration colored patterns and lowers low-iteration grey escape regions. They meet at half the peak height. **Topside** reverses the mapping. The peak horizon control sets `k = 1 + 2 tan(angle)` with an eye height of 1. Side, angle and both relief sliders persist locally. A fresh session starts at −12° so the opening plateau stays below the eye. Positive settings may put the eye inside the surface. Collision response remains future work.
- **Grey relief** and **Pattern relief** independently scale the distance from the coast. At 0% that region is flat at the coast, 100% keeps the original shape and 200% doubles its extent. Topside reverses direction while each slider stays attached to its color class. The sliders update shader uniforms and contact heights without rebuilding the mesh.
- The overlay includes level mix, first terrain draw in milliseconds, root gaps, failed downloads, raw min/max height, sampled elevation under the eye, frame and CPU time, draw calls and triangles. Retry failed files in place. A source identity change reloads the view.

## Rendering path

`MeshFlightSelection.js` requests two whole-world `mesh_terrain` plans (2048 and 4096) and checks their epoch, namespace and profile against `mesh_inventory`. V2 requires an exact revision. V3 allows newer inventory revisions during production. Each download uses namespace and profile, then the worker verifies the planned file digest and tile identity. A revision change rechecks the level 3–5 catalog and retains the scene when those files are unchanged. Both plans include child quartets. For levels 6–10 the selector requests local 4×4 parent blocks with child quartets, with two plans in flight and 256 cached blocks. It checks the camera frustum and haze distance and uses projected grid spacing with 1.05 and 0.85 pixel thresholds. The selector runs at most ten times a second on movement, setting changes or file arrivals.

`MeshFlightStream.js` permits four pending reads or staged files, cancels obsolete work, pins the roots and bounds the remaining cache to 176 non-root files. `MeshFlight.worker.js` checks the compressed SHA-256, decodes the compact profile and window metadata, and prepares stored-tone RGBA pixels. Each frame installs at most one file. Both hemisphere placements share elevation and texture data.

`MeshFlightTerrain.js` uses the SDK validity-aware topology and the same triangles for height queries. Full detail uses stride 4 at levels 3 and 4 and stride 2 at levels 5–9, with native stride 1 at level 10. A fixed scale keeps the coast stable as the visible tiles change. World endpoints use double precision relative to the eye, divided by flight altitude. East is positive X and north is negative Z. The renderer uses mipmaps and squared-distance haze. Mixed-level edges are not welded. Stored tones can change across tile boundaries.

## Frame-time governor

The overlay shows the source levels and current geometry setting. **Full** draws 65×65 grids on levels 3–4 and 129×129 on levels 5–9 and 257×257 at level 10. **Near** drops levels 3–4 to 33×33 and retains full grids at level 5 and above. **Base** doubles each stride and raises the automatic refinement threshold by 50%. Canvas resolution and texture sampling stay unchanged.

The governor targets 60 FPS. Two consecutive half-second windows averaging over 18 ms per frame drop one step. Six windows at or below 17 ms restore one step. If a promotion fails within five seconds, the next recovery wait doubles up to 24 seconds. Hidden or inactive views and gaps of one second or longer reset timing. Only visible terrain counts.

Both grids are prepared during initial decode and share the texture. A separate elevation array and coastline mask for the fallback cost about 260 KiB of CPU memory per cached file, plus topology and any GPU uploads. A selection change swaps the active geometry and contact topology together across both hemispheres. A grid change alone does not require new mesh reads.

## Coastline relief

The worker classifies each draw triangle from all valid native samples in its footprint, including negative pattern codes other than the invalid sentinel. A mixed triangle lies at half height. The distance from that height is half the square of one minus the stored normalized log height, eased to zero over four grid intervals near the shore. This deliberately flattens features narrower than a triangle. The texture, v2 files and validity mask stay unchanged.

The east and south edges lack a separate row of pattern data. When same-level neighbors arrive, the renderer combines edge classifications and uses the smaller relief magnitude at shared vertices. The mirrored placement and contact queries use the same elevation buffer. The worker does the interior work once per file, with no extra draw calls or per-frame shoreline scan.

## Tone comparison on Fracto-4

Run `npm run preview:mesh-tones -- 98` in the UI checkout to generate the ignored local archives from a ready level 3–5 inventory. The script uses four concurrent read-only requests and checks the namespace, revision, code and compressed digest. A tile outside a complete flight quartet still contributes to its neighbors. The experiment uses ready mesh samples as its source. A missing mesh is absent from the sample, even if its underlying source tile exists.

Reload Games → Test at localhost:3106, select a lab host, and use **Tone window**. The default **3×3 stored** reads v2 unchanged. **5×5 direct** uses one histogram per category for the whole 25-tile footprint. **5×5 blended** balances each corner over the nearest 4×4 tiles, then bilinearly interpolates their four tones for each sample before rounding. Their union is the same 5×5 footprint. Both placements of reflected rows contribute. Coordinates 0 and 255 use the exact shared corner weights, so equal iterations in the same category on either side of a same-level edge get equal tones. Pattern hue, texture filtering and geometry are unchanged.

Changing the menu reconnects the stream. Each preview loads one compressed archive once per connection and checks its digest and complete source list before drawing. If the inventory changes, regenerate the archives or return to stored tones. For a timed circuit use `npm run benchmark:mesh-flight -- 98 blended` (or `flat`, `stored`). The report gives matching pair count and then, per variant, differing pairs, mean absolute tone difference, p95 and maximum. Differences in source values, LOD and texture mipmaps are outside this metric.

## Verification

Run `npm run test:mesh-flight` and `npm run test:simulator` from the UI checkout.

For a live comparison run `npm run benchmark:mesh-flight -- 98`, open the printed loopback URL in a WebGL2 browser, and keep it in the foreground. Stop with Ctrl+C and repeat with `182`. The test uses the installed meshes through a read-only proxy, checks L3, L4 and adaptive selection, then flies a 12-second low figure eight. The 960×540 canvas excludes dashboard rendering. It records first draw separately from the timed circuit, including frames over 100 ms, and checks the two relief samples. Use the same device, browser and screen settings for both origins. See the A3 results in the root `docs/mesh-automatic-production.md`.
