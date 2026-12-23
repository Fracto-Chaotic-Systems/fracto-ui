# Mesh flight

**Games → Test** opens the live v2 renderer. Games → Play keeps its original ray-traced view. The flight controls, flight state, autopilot, instrument panel and atmosphere settings are shared. The test page makes read-only terrain requests to the selected tiles service. It never claims work or changes mesh production.

On Fracto-4, `http://localhost:3106/games` uses the local v1 tiles service for other views. Feature Tests defaults to read-only v2 GETs from .98. Use the source menu to switch to .182, or choose localhost once port 3104 serves v2. No cookies or authorization headers go to either lab origin. Deployed pages and other UI ports keep using the configured tiles backend.

If Windows bind-mounted changes are visible in the container but Vite still serves a stale module, refresh the Vite configuration from the container with `docker exec -w /app/servers/fracto-ui fracto-fracto-dev-1 touch vite.config.js`, then reload the page.

## Flying

- **Adaptive 3–5** starts with ready northern level-3 files and mirrors them south. Close terrain can replace each parent with four children. Missing children, damaged files and incomplete downloads leave the parent in place. Missing roots and holes reveal the reference grid and have no sampled surface. **L3** and **L4** isolate a single native level for comparison.
- **Beneath** raises low-iteration colored patterns and lowers low-iteration grey escape regions. They meet at half the peak height. **Topside** reverses the mapping. The peak horizon control sets `k = 1 + 2 tan(angle)` with an eye height of 1. Side and angle persist locally. A fresh session starts at −12° so the opening plateau stays below the eye. Positive settings may put the eye inside the surface. Collision response remains future work.
- The overlay includes level mix, first terrain draw in milliseconds, root gaps, failed downloads, raw min/max height, sampled elevation under the eye, frame and CPU time, draw calls and triangles. Retry failed files in place. A service inventory revision change reloads the view.

## Rendering path

`MeshFlightSelection.js` requests two whole-world `mesh_terrain` plans (2048 and 4096) and checks their epoch, namespace and revision against `mesh_inventory`. Both plans include child quartets. In adaptive mode the selector checks the camera frustum and haze distance and uses projected sample size with 1.05 and 0.85 pixel thresholds. At most 12 visible level-4 placements refine to level 5 at once. The selector runs at most ten times a second on movement, setting changes or file arrivals.

`MeshFlightStream.js` permits four pending reads or staged files, cancels obsolete work, pins the roots and bounds the remaining cache to 128 intermediate and 48 fine files. `MeshFlight.worker.js` checks the compressed SHA-256, decodes the v2 profile and window metadata, and prepares stored-tone RGBA pixels. Each frame installs at most one file. Both hemisphere placements share elevation and texture data.

`MeshFlightTerrain.js` uses the SDK validity-aware topology and the same triangles for height queries. Strides are 8 at levels 3 and 4 and 4 at level 5. A fixed scale keeps the coast stable as the visible tiles change. World endpoints use double precision relative to the eye, divided by flight altitude. East is positive X and north is negative Z. The renderer uses mipmaps and squared-distance haze. Mixed-level edges are not welded. Stored tones can change across tile boundaries.

## Coastline relief

The worker classifies each draw triangle from all valid native samples in its footprint, including negative pattern codes other than the invalid sentinel. A mixed triangle lies at half height. The distance from that height is half the square of one minus the stored normalized log height, eased to zero over four grid intervals near the shore. This deliberately flattens features narrower than a triangle. The texture, v2 files and validity mask stay unchanged.

The east and south edges lack a separate row of pattern data. When same-level neighbors arrive, the renderer combines edge classifications and uses the smaller relief magnitude at shared vertices. The mirrored placement and contact queries use the same elevation buffer. The worker does the interior work once per file, with no extra draw calls or per-frame shoreline scan.

## Verification

Run `npm run test:mesh-flight` and `npm run test:simulator` from the UI checkout.

For a live comparison run `npm run benchmark:mesh-flight -- 98`, open the printed loopback URL in a WebGL2 browser, and keep it in the foreground. Stop with Ctrl+C and repeat with `182`. The test uses the installed meshes through a read-only proxy, checks L3, L4 and adaptive selection, then flies a 12-second low figure eight. The 960×540 canvas excludes dashboard rendering. It records first draw separately from the timed circuit, including frames over 100 ms, and checks the two relief samples. Use the same device, browser and screen settings for both origins. See the A3 results in the root `docs/mesh-automatic-production.md`.
