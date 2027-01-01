# UI data preparation

Run `npm run generate:flight-manifests` after changes to torch geometry,
the figure-eight path or camera selection. Commit the generated
`src/pages/games/meshflight/FlightManifests.json`. To check for drift,
run `npm run generate:flight-manifests -- --check`.

`npm run benchmark:mesh-loading -- 5` runs five cold/warm W4-F1b pairs
against the development tiles server on port 3104. The launcher
`benchmark_mesh_loading.mjs` bundles the flight runtime and worker, serves
them on loopback, and starts Chrome or Edge with a temporary profile.
Set `CHROME_PATH` to select another Chromium executable. The default is
three pairs. Use `npm run --silent benchmark:mesh-loading -- 5` for JSON
on stdout. See the [measurement definitions](../src/pages/games/meshflight/README.md#browser-loading-benchmark).

For one full W7-N1a cold/warm pair, use
`npm run benchmark:mesh-loading -- 1 98` or replace `98` with `182`.
These are live read-only lab requests. The local 75-file fixture has no
intermediate levels. Lab runs time the 114 corridor files separately from
the complete fixed layout including background scenery. The report includes
cached startup, background validation and the observed triangle peak.

`telemetry_plugin.js` instruments the Vite server process. It starts each emitter
when that HTTP server begins listening and awaits durable shutdown after HTTP
drains. Vite prepares the next generation before closing the old one, so starting
in `configureServer` would reuse an emitter that the old generation then closes.
`serve_ui.js` initializes the same SDK middleware for production.
Only server processes/proxies emit; browser visualization remains separate.

`component_publications_proxy.js` forwards `/api/component-publications` (publish a
saved component for play, read its publication log) to the asset service with a
300-second timeout, because packaging takes about a minute.

`component_runtime_proxy.js` is a transport-only mount for direct UI ports,
forwarding `/api/component-runtime` to asset-owned immutable published files.
Lab/public origins use the established canonical `/api/asset/component-runtime`
Nginx route. Neither proxy reads asset files, resolves catalog entries or queries
the authoring database.

`measure_grass_grounding.js` reads the saved grass strip and pinned material
models through service endpoints, samples 49 native wind poses through the real
stage transforms, and reports minimum soil overlap for all current grass scales
and anchors. It performs no component writes. Run `node scripts/measure_grass_grounding.js`
with the local data and asset services running.

`component_planner_proxy.js` is the transport-only stage bridge from
`/api/component-construction` to the AI service's `/construction` browser route,
mounted in Vite and production `serve_ui.js`. It preserves origin/session checks,
strips caller machine/service tokens, propagates disconnect cancellation and uses
a 180-second deadline. It never reads AI credentials or builds inference context.

`component_documents_proxy.js` is a bounded, transport-only proxy to the data
service's `/component-documents` endpoint. Clients use the canonical
`/api/data/component-documents` path; Vite and direct UI ports proxy it and retain
the legacy `/api/component-documents` alias. Data-service auth and
origin checks own authorization. No browser-supplied internal token is forwarded.

`environment_catalog_plugin.js` mounts the transport-only catalog proxy in Vite.
Inventory clients use `/api/asset/environment-catalog`, matching the established
public nginx `/api/asset/` route. Vite and direct UI servers mount the same path;
the older `/api/environment-catalog` mount remains for compatibility. Listing,
preview files, catalog edits, model imports and MIDI operations share the canonical
namespace, so public deployments need no additional compatibility location.
`environment_catalog_proxy.js` streams requests to the loopback asset service
selected by `FRACTO_ASSET_PORT`, forwarding necessary content/session/origin/range
headers while excluding internal service tokens supplied by browsers. A bounded
timeout covers Blender conversion; connection errors become sanitized 503s.
`serve_ui.js` serves the built UI and the same proxy in production. It lives here
rather than in the root. None of these modules opens asset files or MySQL.

## Pong screen clip

`render_pong.py` creates an original 16-second, silent Pong-style video
(`pong.mp4` in the current directory by default). It draws RGB frames using Python's standard library
and pipes them to FFmpeg for H.264 encoding. Pass `--ffmpeg <executable>` when
FFmpeg is not on PATH. Optional `--output`, `--seconds`, and `--fps` control the
render. It refuses existing output, stages an unsupported `.part` file while
encoding, fully decodes the result for verification, then publishes the finished
MP4. Add a clip to the TV by cataloguing it into the media catalog's `tv screens`
folder with the asset server's `scripts/catalogue_media.py`.

## Corner CRT preview

`media_runtime_proxy.js` forwards `/api/media-runtime` (read-only media feeds and
their files) to the asset service. Game Play's TV plays the `tv-screens` feed,
which is the media catalog's `tv screens` folder; the former `public/screens`
folder and its Vite scanning plugin are gone.

`crt_screen_preview.html` exercises the same production component with selectable
face, static, image, locally generated video, animation, mixed-layer, playlist,
portrait and library-video modes. The playlist, portrait and library-video modes use the `tv-screens` media feed.
Portrait mode uses a real vertical image to inspect the top-to-bottom crop/pan.
It owns and releases its demonstration video stream. Move the pointer and click
the glass to check mapping at different angles and in both arm poses.

`crt_preview.html` mounts the production games CRT with its text catalog, without
service discovery, authentication, or saved preferences. Open
`/scripts/crt_preview.html` on Vite, move the pointer to test swivel/tilt, and use
the TV screen (including keyboard activation) to extend/retract the neck. The fixture
uses a 320px sidebar; resize its root to inspect narrower layouts.

Flight fixtures use the current always-visible controller action display; they
no longer depend on a removed controller-actions visibility setting. Vite scans
only `index.html` for startup dependency optimization. Preview pages remain
available on demand; generated HTML reports are not application scan entries.
`test/flight_preview_entries.test.js` bundles both fixtures to catch missing local
exports and validates the development scan entry.

## Dashboard textures

`dashboard-textures.py` downloads the approved Poly Haven Oak Veneer 01 diffuse
map and ambientCG Metal011 and Wicker010A 1K JPG archives, converting their color maps to WebP under
`public/dashboard/`. Run with Python and Pillow installed; neither is required
at application runtime. Source and license information is in that asset folder's
README. Output includes archive checksums and encoded sizes.
It also fetches the public-domain Iridescent Fluid Abstract JPEG for the animated
mother-of-pearl finish and encodes it at WebP quality 85.

## Integrated flight validation

`flight_validation.html` mounts the actual production dock, on-screen controller,
command mapper, and instruments with isolated in-memory settings. Open
`/scripts/flight_validation.html` on Vite. It provides heading wraparound,
invalid/missing telemetry, 60-frame streaming, fullscreen, and synthetic touch
press/cancel checks. Actual button clicks and joystick drags update its retained
action/peak-movement diagnostics; streamed telemetry should not increment the
game parent's render count. Resize to test cramped-area fallback and recovery.
The touch buttons synthesize PointerEvents through the real controller target;
physical touchscreen and OS gesture behavior require separate hardware testing.
See `src/pages/games/flight/README.md` for the validation record and environment
limits. This fixture never writes saved user preferences.

## Flight control mapping fixture

`flight_controls_smoke.html` mounts the production control preferences and action
help overlay against synthetic held input and the mapped command store. Open
`/scripts/flight_controls_smoke.html` on Vite. Hold cross, edit its assignment,
and verify the effective help changes immediately. Assign the left vertical
axis to pitch, hold it up, and test inversion, sensitivity, and dead zone.
The half-trigger sample checks analog strength; release/disconnect clear output.
Changes use the game's saved flight-control preferences; restore defaults after
testing. The fixture enables help only in memory and does not change the saved
controller-actions switch. Its AppText import precedes AppSettings to respect
the existing Dom/RootSettings module initialization cycle in standalone fixtures.

## Flight instrument compatibility fixture

`flight_state_smoke.html` mounts the production instrument groups and status
caption against the flight-state store. Open `/scripts/flight_state_smoke.html`
on Vite. Publish sample telemetry to update all six readings without increasing
the parent render count; test unavailable status, preview reset, and unmounting
and remounting. All fixture readings are synthetic. See the contract in
`src/pages/games/flight/README.md`.

`flight_indicators_smoke.html` mounts the six planned flight instruments with
React StrictMode, synthetic flight values, custom scales, and a 150px size.
Open `/scripts/flight_indicators_smoke.html` on the Vite server. Use **Change
flight values** to exercise updates (including heading 359 to 1) and **Remount
instruments** to exercise cleanup and mounting. Inspect the browser console as
well as the on-page error output. This is a development fixture, not a gameplay
route or a flight simulation.

`npm run test:flight-indicators` checks both package export formats against the
application's React runtime. Browser rendering and production bundling must also
be checked when upgrading the dependency.

`wordnet-convert.js` reads WordNet 3.1 data.noun, locates the abstraction /
abstract_entity synset by lemmas, and follows noun hyponyms (~) and instance
hyponyms (~i). It retains original offsets, synonyms, glosses, lexicographer
categories, children and hypernym links. Parents outside the extracted branch
remain source references. Cycles and missing descendants are rejected.
The JSON embeds the source license and a separate LICENSE.txt is written.

Run from this UI repository:

```powershell
node scripts/wordnet-convert.js D:/mediaplex/wordnet/wn3.1.dict/dict public/wordnet/abstract-nouns.json
node --test test/wordnet.test.js
```

The source dictionary is read only. Generated output is loaded on demand;
the running browser and deployed server do not need the source directory.
Format reference: https://wordnet.princeton.edu/documentation/wndb5wn

## Feature catalog checks

`render_chaotic_bars.py` reads `smpte-color-bars.png` (current directory by default;
recreate it with FFmpeg's smptebars source) and generates
`smpte-color-bars-chaos.mp4`, preserving the pattern geometry while shuffling
colors at irregular intervals. It uses Python's standard library and FFmpeg,
refuses to overwrite output, and verifies a full decode before publishing it.
Run `python scripts/render_chaotic_bars.py --ffmpeg <ffmpeg-executable>`.

`check_feature_catalog.js` is the Node CLI and assertion layer for the reviewed
`src/features/catalog.json`. It runs before npm builds and is exercised by
`test/feature_catalog.test.js`. It requires the surrounding Fracto checkout for
the catalog's cross-repository evidence references.

`catalog_source_facts.js` parses JSX and resolves only literal registry metadata
using the declared Babel development dependency. It reads source syntax without
executing modules. `catalog_navigation.js` maps those bindings to routes, sidebar
destinations, labels, titles and direct panel setting references. Unsupported
dynamic expressions fail rather than being executed or silently omitted.

These source tools validate metadata. The npm prebuild then invokes the root
`build_knowledge_bundle.js` command, which renders and publishes the deterministic
artifact without opening a knowledge store or skill registry. See
`../src/features/README.md` for catalog fields and update procedure.

inventory:probe-fbx <asset-id> [UI origin] [category] runs the UI FBX parser and
resource URL resolver against the live catalog/proxy, fetching actual referenced
image files. It substitutes texture construction to run without a browser/GPU;
this verifies geometry and texture delivery, not WebGL rendering. Defaults are
localhost port 3006 and material. It prints counts only and modifies no assets.

inventory_preview_validation.html?id=ASSET_ID&category=material is a read-only
browser probe served by Vite. It uses the real model loader and scene through the
UI catalog proxy, checks morph movement and counts WebGL errors, then exercises
roughness and animation toggles. The final JSON appears below the canvas. It
never edits catalog records. This complements the headless FBX resource probe.

The generic environment catalog proxy also relays POST /import/inspect. Archive
model discovery and codec validation remain entirely in the asset service.
