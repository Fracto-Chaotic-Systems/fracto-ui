# UI tests

`mesh_loading_browser.js` is the browser entry for `npm run benchmark:mesh-loading`.
It exercises the flight autopilot, WebGL scene, worker pool and IndexedDB using
the local W4-F1b meshes. It verifies the original sample fingerprint, byte count,
cache hits and lap coverage. Run it separately from the Node tests because
it requires a populated development tiles service and WebGL2.
The optional lab mode verifies the W7-N1a corridor and records first draws
at levels 7, 8 and 9. Both modes check stable resident files, geometry and
cutouts across 96 positions and require zero mesh reads during the lap.
The Node flight suite checks every generated route,
missing layers, inventory checks and clipping in both hemispheres.

`npm run test:telemetry` covers summary replay/freshness, correlated event order, bounded logical topology, credentialed service-prefix transport, chunked live bootstrap/access denial, deferred React batches, server-tab navigation and Vite emitter generation/shutdown handoff. Browser review exercises React Flow selection and real retained error/action lookup.

`games_play_grass_variant.test.js` checks the pinned Ladybug zoomies binding,
all 20 insect speed/clip-clock changes, source-revision rejection, base immutability
and grass animation isolation, including the selected heading-varied algorithm.
Package-loader tests retain source revision for
variant compatibility checks without adding authoring requests.

`games_play_intro_title.test.js` verifies the sudden FRACTO cue at audio 29.5s,
buffering/hidden-tab behavior and cancellation before the cue.
It also checks the audio-driven five-second fade from 37.21s to 42.21s,
including buffering and observing the clock after the title has expired.
The play flow test keeps this title confined to the confirmation scene and removes
it on entry to play.

`games_play_traversal_start.test.js` checks randomized, separated entry points,
reload persistence, optional storage and forward movement away from the turns.
It also checks that eligible starts contain a ladybug's full wandering area
through the first eight seconds of camera travel at desktop and portrait sizes.
The renderer test checks that its initial camera uses the selected route offset.

`component_ordered_reveal.test.js` checks the ladybug/stone/dirt/grass order even
when downloads finish backwards, empty categories, shadow fades, later sections
and cancellation. It also verifies full material visibility at 4.0/10.25/17.5/23.5/26.5s,
separate sparse/dense grass fades, buffering and delayed-download independence.
Prelude clock tests check the exact 0.47/2.87/4.0-second text/audio cues and
late-frame catchup.
The grass renderer test checks that the camera and animation
advance before initial content is ready, even while section residency is pending.

`crt_initialization.test.js` verifies that cold graphics setup yields to browser
paint and that abandoned/StrictMode mounts cancel before WebGL allocation. The
play flow test checks stable TV identity across repeated resets.

`games_play_confirmation.test.js` covers irregular phrase holds, short bursts,
hidden-tab pausing and timer cleanup.
`games_play_flow.test.js` checks development startup, Reset → Prelude → confirmation → play,
repeated reset, abandoned prelude completions, fresh interactive state and session
effect cleanup. `games_play_fullscreen.test.js` covers the Reset game action in
the control section and verifies that it does not modify saved preferences.
`games_play_prelude.test.js` covers the timed typography, simultaneous TV/CHAOS
reveal, slow final fade, hidden-tab handling and cancellation.
`games_play_prelude_audio.test.js` covers synchronous playback from Reset, pause
and resume, retry, stale callbacks and soundtrack disposal. The
flow test also checks click capture and continuity of the shared CRT instance.
It verifies that background/TV clicks and stage keys cannot bypass the final
message, that skipping the typography still requires confirmation, and that a
stale confirmation callback cannot advance a later run.
The title remains mounted in every phase, with the same game-area container.

`component_runtime_package.test.js` verifies pinned manifest identity, static
resource URLs, no authoring requests/fallback, and canonical lab routing. The
Play lifecycle test loads the runtime package rather than an editor database row.

`games_play_grass.test.js` checks read-only loading/cancellation/disposal and the
actual path camera's downward pose and all viewport corners throughout both
half-turns at desktop, fullscreen, mobile and extreme aspect ratios. Live
Play-page checks cover foreground stacking and controls.

`component_stage_shadows.test.js` checks full-floor light-space coverage for
translated long components at several light directions, GPU-capped shadow maps,
transparent foliage shadow cutouts and clone-specific depth-material disposal.
It also checks close-view fitting preserves offscreen caster reach. The live
`fixtures/sparse-grass-shadows.html` regression checks real sparse-leaf shadow
pixels against an unshadowed baseline using the registered alpha texture.

`component_stage_lighting.test.js` checks the materials-compatible light direction
and intensity mapping, authored slider edits and invalid/busy input handling.
The content suite checks lighting edits preserve the current animation pose.

`component_construction_document.test.js` covers reading/editing component
Markdown, legacy empty documents, shared save/load/undo history, disabled controls
and inert link/image presentation. Proposal tests check description preservation
and stale hashes after a description edit. Live browser checks exercise both
editor views, save/reload and the grass-strip description.

`component_build_evaluation.test.js` applies eight shared representative builds
through the proposal reducer and actual Three.js content renderer with synthetic
prototypes/neutral floors. It verifies counts, authored scale/extents and geometry
after undo/redo. Texture decoding/visual quality are outside this test. The hook
tests also retain a populated wooded-path draft on engine/catalog failure.

`component_memory_store.test.js` covers AppSettings serialization/reload, revision
edits/deletes, storage-failure rollback and explicit reset of invalid schemas.
`component_memory_controls.test.js` exercises actual review forms, inspect/edit,
enable/disable, delete confirmation and preserved revisions. The planner hook tests
also cover guidance projection and invalidation/cancellation on memory changes.

`component_proposal.test.js` checks separate previews, canonical hashes, stale
and invalid proposals, material failures and one-step Apply/undo/redo.
`component_planner_hook.test.js` runs the actual hook with a deterministic hook
harness and injected transport: clarification context, reducer acknowledgement,
late cancellation and edits during planning/Apply. `component_planner_proxy.test.js`
checks HTTP transport, credential stripping and deployment mounts. No model is needed.

`component_stage_content.test.js` verifies source-unit/axis/anchor transforms,
shared resource caching, name-only edits, transform updates and late-load disposal
using real Three.js objects and injected transport/model loaders.

`component_stage_animation.test.js` checks synchronized looping morph playback
across 809 clones, unchanged placements/source prototypes, static assets and cleanup.

Stage content tests also verify authored object patrols, component speed scaling,
forward-facing return legs, pause, disposal and immutable document transforms.

Set `FRACTO_TEST_COMPONENT_ANIMATION=1` to run
`live_component_animation.test.js` against the running local stack. It reads the
saved grass strip through the data API and its original GLB through the asset
API, then verifies real morph playback on all 809 patches, unchanged placement
and cleanup. It uses the saved component multiplier and compares every
grass patch's morph weights against an independent reference mixer at that speed;
additional insect objects are excluded from this grass-only check.
Textures are stubbed; no component or catalog data is changed.

`material_metadata_form.test.js` checks blank metadata preservation, explicit
vector parsing, tag normalization and rejection of incomplete vector components.

`node --test test/component_stage.test.js test/component_document_state.test.js`
exercises new/back/resume, unsaved replacement checks, saved-snapshot dirty
tracking, undo/redo across saves and history reset on load. The data service owns
HTTP/SQL persistence tests; the root SDK tests validate complete documents and
bounded history. `component_documents_proxy.test.js` checks the transport boundary.

`environment_catalog_proxy.test.js` exercises the UI's transport against an HTTP
contract double. It verifies payload and origin/session forwarding and exclusion
of browser-supplied service tokens without importing another service's modules.

- `node --test test/inventory_camera.test.js` checks tight projected framing for
  wide/flat assets and visibility of the model and meter references across aspect
  ratios.

- `node --test test/inventory_material_preview.test.js` verifies the FBX
  zero-opacity shared-texture cutout repair without altering other transparency
  conventions or other model formats.

- `node --test test/inventory_grass_density.test.js` verifies that 1× retains
  existing placements, added instances remain inside the field, counts and
  triangle statistics change correctly, zero keeps the ground, and repeated
  adjustments are deterministic without changing source geometry/materials.

- `node --test test/inventory_catalog.test.js` covers attribution editing,
  preservation of original metadata/history and source hashes, asset-scoped
  browser persistence, imported-record validation, safe links, and conflict-aware
  local file writes including aborted failures. It uses in-memory file mocks.

- `crt_playlist.test.js` checks shuffled coverage, no immediate media repeats,
  face interludes, variable dwell times, reduced-motion pause, encoded catalog
  URLs, file-type filtering, polling when filesystem events are missed, and
  dev-server catalog watcher cleanup. `test:crt`
  includes it alongside the screen compositor and mechanical tests.

- `crt_screen.test.js` covers irregular face/static cadence, reduced motion,
  portrait top-to-bottom zoom/pan and per-selection clock resets,
  image/video aspect fitting, ordered/isolated layer composition, animation
  timing, loading/error fallback, CORS rejection, and owned-media cleanup.
  Run alongside `crt_mount.test.js`; `/scripts/crt_screen_preview.html` checks
  the same compositor on the moving production glass in a browser.

- `crt_mount.test.js` checks that the robotic CRT neck keeps both arm lengths
  fixed and the links behind the cabinet over extension, idle bob, swivel, and
  tilt, with the wrist attached to the rear plate. It verifies dangling cable
  endpoints, slack, reusable buffers and reduced-motion sway. The glass is
  convex with forward-facing normals, valid texture coordinates, and rounded
  corners. Run with `node --test test/crt_mount.test.js`; the production browser
  preview is `/scripts/crt_preview.html`.

- `flight_simulation.test.js` verifies controller-to-flight integration, analog
  speed changes, pitch/bank/yaw and climb/turn readings, default movement channels,
  held attitude on release, frame-rate consistency, model bounds, elapsed-time
  caps, live remapping/inversion, disconnect, focus/visibility pause without
  catch-up, and frame/listener cleanup. It is included in `test:flight-indicators`.

- `flight_controls.test.js` checks button/axis remapping, unassignment, dead-zone
  rescaling, sensitivity saturation, pitch inversion and effective help, analog
  triggers, invalid preferences, immutable snapshots, live rebinding of held
  input, disconnect/reset, no-op updates, and subscription cleanup. It is included
  in `test:game-controller`. The production overlay and preference subscribers
  are also exercised in `/scripts/flight_controls_smoke.html`.

- `flight_instrument_settings.test.js` covers malformed saved preferences,
  independent placement defaults, speed/pressure conversions, colored-band and
  scale conversion, presentation ranges, and fitting custom counts on each side
  in compact and wide views. It also checks all 729 placement combinations at
  eight dimensions and the readable-size fallback/recovery without preference
  changes. It is included in `test:flight-indicators`.

- `flight_state.test.js` checks atomic immutable telemetry snapshots, explicit
  unit/sign mapping to instruments, partial updates, normalization, malformed
  data, no-op notifications, unsubscribe, reset, and per-game isolation.
  It is included in `test:flight-indicators`. The production subscribers are
  exercised in `/scripts/flight_state_smoke.html`.

- `games_play_controls_layout.test.js` checks that instrument groups and the
  controller fit desktop, compact, short, and fullscreen game-area bounds.
  It is included in `test:game-controller`.

- `flight_indicators.test.js` verifies the six planned flight instruments render
  accessible, finite SVG output with the application's React runtime through
  both ESM and CommonJS exports. Run with `npm run test:flight-indicators`.
  Browser updates/remounting use `scripts/flight_indicators_smoke.html`.

- `midi_resource_allocation.test.js` covers windowed eviction, active voice pins,
  buffer-free note descriptors, adaptive lookahead, persistent decoder
  reservations across cancellation/retry, bounded downloads, buffering without
  skipped notes, and Stop during a buffer wait. It is included in `test:midi`.
  `midi_browser/serve-long-piece.mjs` separately verifies the complete supplied
  Hammerklavier file through native browser audio; see that folder's guide.

- `game_controller.test.js` checks normalized input, subscriptions, physical-pad
  isolation, blur/visibility/cancellation reset, cleanup, failed mount recovery,
  action descriptions for simultaneous buttons and consolidated stick activity,
  and palettes.

- `games_play_fullscreen.test.js` verifies fullscreen entry/exit, browser Escape
  synchronization, rejection recovery, unsupported browsers, listener cleanup,
  and controller/device and color dropdown options, restoration, fallback, and
  persistence, plus the controller actions toggle.

- `games_play_settings_layout.test.js` checks the Settings drawer's initial width,
  content-relative splitter bounds, restored positions, and resize behavior.

- `points_orbital_backend.test.js` verifies exact-coordinate lookup URLs,
  abort signals, and the selected-ID-only browser calculation request.

- `points_stored_orbitals.test.js` verifies exact-core lookups, explicit one-entry
  calculations, bounded-job polling, post-save reload, stale-response rejection,
  request/timer cleanup, and the lower panel's empty/error and progression views.

- `points_minibrot_tabs.test.js` checks free/inline/nodal list types, keyed
  remounts, selection callbacks, viewport resizing, and observer cleanup.
  Run with `node --test test/points_minibrot_tabs.test.js`.

- `study_points_layout.test.js` verifies the Orbital points divider defaults,
  nested right-panel geometry, independent persistence through AppSettings,
  reload restoration, small-screen bounds, and subscription/observer cleanup.
  Run with `node --test test/study_points_layout.test.js`.

- `minibrot_terrain_cache.test.js` verifies selected-ID job submission, polling,
  duplicate prevention, failure recovery and stale-result suppression on unmount.

This directory contains Node.js tests for UI behavior and pure feature helpers.
Run a focused suite with its `test:*` script in `package.json`; tests use the
built-in `node:test` runner and do not require a browser unless noted.

- `simulator_terrain.test.js` verifies scope-relative height, sample/texture
  orientation, standard colors, missing-data holes, full 1000/1500/2000-edge geometry,
  3500/5000 edge limits and detail requests using memory-bounded fixtures,
  progressive detail, worker transfers/cancellation, stale results and cleanup.
  It also checks Gaussian smoothing, normalized missing-data handling,
  unchanged source data/colors, scope/25 bounds and fixed 100% worker smoothing.
  Lighting tests check bounded persisted settings, shader integration and uniform
  updates without terrain reloads or geometry/texture replacement.
  Progress tests cover stage ordering, measurable construction percentages,
  preview/detail resets, stale-message suppression and failure cleanup.
  Camera regression tests ensure resolution changes and reloads preserve zoom,
  orbit and pan, while selecting a different navigator region refits the view.

- `admin_commit_timeline.test.js` verifies commit timeline grouping and
  presentation helpers.
- `admin_reference_tree.test.js` verifies construction and restoration of the
  Reference page's repository tree.
- `admin_servers_address_book.test.js` verifies URL normalization, duplicate
  merging, invalid-input preservation, and serialization above the default
  AppSettings object-size limit, plus validation of the remote health contract.
- `auth_callback_error.test.js`, `authenticated_entry.test.js`, and
  `welcome_auth_states.test.js` verify login callback errors, authenticated
  entry navigation, and welcome-page authentication states.
- `automation_engine.test.js` verifies page automation scheduling and state
  transitions.
- `circuitry_audio.test.js` and `circuitry_audio_controller.test.js` verify
  circuitry audio behavior and its controller.
- `orbital_pipeline_contract.test.js` verifies the UI contract for orbital
  processing.
- `video_edit_history.test.js` verifies video-edit history behavior.

`admin_server_clients.test.js` covers client-table refresh overlap, selected-server
unmount handling, and empty versus restricted results. `remote_server_clients.test.js`
checks direct/nginx discovery and ensures remote requests never include cookies.

## Mesh transforms

`mesh_heat_map.test.js` verifies navigator request parameters, canvas level
filtering, cancellation and late-response rejection during navigation,
revision/namespace polling, selection preservation, timeout/retry behavior,
rebuild-generation changes even when namespace and revision repeat,
unmount cleanup, and sizing within the endpoint's rounded pixel limits.
Run with `npm run test:mesh-heat-map`.
`mesh_coverage_table.test.js` checks Generate-compatible columns, plain numeric
counts, exact differences, shades and a read-only table without checkbox selection.

mesh_transform_operations.test.js verifies explicit start, captured region/level/count, stop/resume accounting, stale responses, mode guards and the exact operation heading. Run npm run test:mesh-heat-map for these and heat-map/table tests.

mesh_tile_preview.test.js verifies browser/server codec parity, standard palette equivalence, scope/25 relief, immutable cached geometry, request races, height changes, failure recovery and teardown. Included in test:mesh-heat-map and test:mesh-transform.

simulator_mesh.test.js covers manifest-driven loading, persistent-worker reuse, checksum rejection, geometry transfer avoidance, GPU geometry reuse/disposal, mirrored placement, clipping, camera preservation, stale responses and local lighting/wireframe controls. Run npm run test:simulator. simulator_terrain.test.js retains regression coverage of the prior numerical helpers and lighting shader.

simulator_lod.test.js covers camera distance, visibility, the eight-patch limit, hysteresis, failed quartet suppression and stale request rejection. simulator_mesh.test.js additionally exercises child-load fallback and mixed-level worker assembly. These are included in test:simulator.

`simulator_welding.test.js` covers horizontal/vertical edge equality, four-way corner equality, reflected neighbors, invalid/absent geometry, 2:1 transitions in all four directions, collapsed edge coordinates, missing boundary segments, immutable buffers/colors, shader-lighting composition, override reuse and disposal after coarsening. Run npm run test:terrain-welding or test:simulator.

`simulator_escape_relief.test.js` compares escape scaling against a full terrain
rebuild with multiplied source iterations, including the escape/pattern boundary,
missing samples, logarithm, cap and smoothing. It also verifies immutable stored
attributes and unchanged pattern interiors. Worker integration checks geometry
invalidation, reuse and restoration at 1×. Included in `test:simulator`.
The 100× jagged-boundary regression checks reduced maximum adjacent height steps
with radius-four smoothing while preserving plateau elevations.

`simulator_navigation.test.js` exercises the real Three.js controllers against
event surfaces: switching preserves rolled/underside poses, only one controller's
listeners remain, fly mode starts stationary, local forward movement works, held
input is cleared on replacement, and disposal removes keyboard handlers.
Powered-flight tests additionally check continuous acceleration, gentle throttle
deceleration, immediate pause, non-repeating Space toggles, resume from rest,
30/120fps equivalence, capped/invalid deltas, throttle limits, bank turning,
unrestricted pitch and focus-gated input.

Scope/instrument tests cover proportional complex-plane speed and altitude at
different navigator scales, signed underside clearance, missing surfaces and use
of the installed region's scope. Instrumentation skips surface queries when off.
Surface tests verify interpolation, mirrored placement, holes and equal/mixed
level shader-welded edges, including restoration after coarsening.

Flight/LOD tests cover speed-dependent lookahead, direction reversal, underside
flight, pause/zero speed, blocked groups, the eight-patch/two-predictive budgets,
and movement during an outstanding request. Controller integration confirms
existing terrain remains displayed during detail loads and on failures; worker
tests continue to verify atomic child-quartet fallback.

Region tests cover inside/outside start poses, narrow aspect ratios, preservation
of inverted/underside poses, signed/unrestricted altitude, directional warnings,
first crossed edge, pause and return-to-start without a base reload. Controller
checks include waiting for terrain, region-change invalidation, resolution-only
pose retention and rejecting a return to an obsolete region's start.

- `wordnet.test.js` covers noun parsing, abstraction graph extraction, multiple
  inheritance, cycle/missing-link rejection, incremental tree expansion, and
  generated dictionary integrity. Run `node --test test/wordnet.test.js`.

- `worlds_mapping.test.js` checks factorization, saved
  mapping validation, and contender consistency with WordNet source senses.

- `worlds_draft.test.js` checks all proposal layers (318 placements, including every cardinality 1-256), compound arithmetic,
  verified WordNet subtype paths, and preservation of user edits on reload.

`node --test test/worlds_database.test.js` verifies database mapping adaptation,
including senses absent from the contenders list and rejection of invalid rows.

`node --test test/worlds_csv.test.js` verifies CSV ordering, factors, edited notes,
Unicode BOM, escaping, multiline values and empty-table headers.

`node --test test/wordnet_navigation.test.js` covers theme links resolving to
materialized WordNet branches, including every current contender sense.

WordNet navigation tests also verify the three-generation detail tree, leaf
entries, shared occurrence paths and cycle protection.

`node --test test/worlds_navigation.test.js` verifies targeted table scrolling,
sticky-header clearance, and safe handling of missing or invalid targets.

World navigation tests also cover independent theme-list scrolling and missing
theme targets.

`node --test test/wordnet_layout.test.js` checks reference splitter bounds and
restoring a saved width into a smaller container.

World database and CSV tests verify that stored world_name values, including
custom names, survive response adaptation and export.

`node --test test/worlds_notes_data.test.js` verifies removal of obsolete note
caches without reading them, plus expected-value saves and response validation.

- `markdown_document.test.js` loads the real shared renderer and worlds notes
  through Vite in middleware mode, checking matching reference typography,
  heading sizes, lists/tables, component overrides, safe links, and explicit
  trusted-HTML opt-in. Run from the UI directory with
  `node --test test/markdown_document.test.js` (also supported in fracto-dev).

`worlds_references.test.js` verifies valid world reference targets and preservation of source text, existing links and code.

- `midi_parser_compatibility.test.js` characterizes midi-parser-js 4.0.4: PPQ,
  tempo, running status, channels, controllers, formats 0/1, SMPTE detection,
  and the required unknown-metadata interpreter workaround. Run with
  `node --test test/midi_parser_compatibility.test.js`. The production adapter is
  tested separately by midi_events.test.js.

- `midi_events.test.js` verifies the plain MIDI adapter: track tempo merging,
  sustain/channel isolation, FIFO overlapping notes, controller resets, safe
  parsing bounds, malformed files, parser hook cleanup and legacy export tails.
  Run `node --test test/midi_events.test.js test/midi_parser_compatibility.test.js`.

- `midi_playback_controller.test.js` verifies playback lifecycle and stale-work
  cancellation, including MIDI channel/sustain integration. `midi_scheduler.test.js`
  checks audio-clock scheduling and independent voices; `midi_sample_cache.test.js`
  checks sample mappings, caching, concurrency, failures and memory bounds.
  `midi_audio_fakes.js` supplies deterministic Web Audio and timer test doubles.
  Run `npm run test:midi` for all MIDI suites. A separate Chromium offline
  render is documented in the games MIDI verification report.

- `midi_browser/` is a reproducible browser integration harness for the player
  hook and panel (its own `PlayerPage.jsx`, which replaced the removed All Music
  page) under StrictMode. It verifies real piano output,
  silent Stop/replacement, replay/completion, context closure, and stale file
  reads. See midi_browser/README.md for the loopback command and generated WAV.
  Expanded MIDI Node suites also cover nonzero context clocks, long notes,
  partially scheduled chord failures, late sample exhaustion, decode retry,
  and 50 Play/Stop cycles without timers or connected voices remaining.

- `midi_display_model.test.js` checks timed display metadata, inferred defaults,
  stable IDs, frozen shared notes, format-0 channel routes, conductor/empty
  tracks and shared-channel sustain/program state. Included in `test:midi`.
  The browser harness also checks immutable song exposure and reference stability.

- `midi_track_geometry.test.js` verifies fit/zoom bounds, center anchoring,
  readable ruler intervals, clipping, long-note interval queries, virtualization
  and a 100,000-note index. Included in test:midi. Browser TrackChecks.js verifies
  actual note pixels, selected labels, scroll alignment, fit/resize, 64-track
  virtualization, 10,000-note density rendering and replacement reset.

- `midi_track_playback.test.js` checks note-state boundaries, follow clamping,
  simultaneous/default event lanes, independent pedal intervals, and one
  audio-clock animation loop with cancellation. The controller suite also
  checks lead-in and replay identity. Browser SyncChecks.js checks real playhead
  accuracy, held-to-sustained transitions, current tempo/meter/pedal values,
  follow-off scrolling, follow-on recentering, Stop and completion states.

- `midi_mixer.test.js` covers route independence, mute/solo precedence, multiple
  solos, volume/pan normalization, live ramps, bus allocation cleanup,
  preparation/replay/replacement state, and preserved unsupported-route errors.
  Included in test:midi. Browser MixerChecks.js measures actual volume, stereo
  pan, mute/solo silence, reset, replacement, Stop and context cleanup.

midi_instruments.test.js covers verified-only providers, per-note original program/bank resolution, provider/version cache isolation, immutable assignments and cancellation/reset/disposal. Browser InstrumentChecks.js exercises actual assignment controls and captured output silence.

Step 6 adds completion/stale-callback and 20-cycle combined controller lifecycle regressions (79 total MIDI tests). Browser ResourceChecks.js accounts for frames, intervals, contexts, product connections and source callbacks; SyncChecks.js also tests audio suspension with a longer six-second fixture. The revised browser run remains pending tool access.

Current instrument migration coverage: 103 MIDI tests (`npm run test:midi`).
`midi_asset_engine.test.js` covers catalog URLs/gates, chunk cache integrity,
memory, bounded voices, cancellation and refresh. `midi_instrument_choices.test.js`
covers live catalog names, coverage and disabled inventory. `midi_browser_capture.test.js`
checks PCM capture after all source inputs disconnect. `midi_asset_engine_probe.mjs`
uses actual HTTP/WAV bytes with a deterministic decoder stub. The browser harness
independently verifies native playback; dated JSON evidence is in midi_reports/.
See ../src/pages/games/music/ASSET_MIGRATION.md for current results and setup.

`midi_catalog_libraries.test.js` adds multi-library identity validation,
scoped program lookup, cache isolation, metadata refresh, 149-entry catalogs and
bounded UTF-8 catalog-stream tests. The MIDI suite now contains 109 tests.

FluidR3 importer integration: midi_asset_engine_probe.mjs --prepared validates
all prepared mappings and loads a real FluidR3 flute WAV through the cache and
voice scheduler with a stub decoder/clock. Default mode tests enabled providers
only. Neither mode changes catalog enablement or substitutes for native playback.

## Instrument audio integrity

`midi_sample_hash.test.js` verifies native and HTTP SHA-256 paths, padding/view
boundaries, multi-chunk hashing, cancellation and corrupt/short sample rejection
before decode. It runs with `npm run test:midi`. The Vite-only
`midi_integrity_browser.html` fixture verifies a synthetic 2 MiB WAV, native decode
and corrupt-byte rejection on an actual LAN HTTP origin without Web Crypto.
It makes no instrument-service requests and produces no audio output.

## Instrument export controls

`admin_instrument_transfer.test.js` covers plan and receipt gates, command races,
lost acknowledgements, navigation recovery, cancellation, backend request shapes
and rendered error states. Run `npm run test:instrument-transfer`.
`admin_instrument_browser.html` mounts the real panel with local in-memory APIs
for visual/manual checks. Serve through Vite and select `?scenario=unsupported`,
`conflict`, or `partial`; default runs preview through verified completion.
The fixture makes no backend requests and cannot export actual instruments.

## Parchment motion

`parchment_motion.test.js` checks the shared slow TV/map force cycle, reduced
motion, gradual spring settling, frame-rate independence,
angular wraparound, momentum continuity when attitude targets change, and fixed
nail/moving handle connections for the taut suspension string. Run
`node --test test/parchment_motion.test.js` with the map and flight-state suites
when changing `ParchmentMotion.js`.

`seed_survey_detect.test.js` supplies the filled and outlined rectangle methods
used by the production canvas overlay. It verifies that marker fills and outlines
share bounds and clear together, while retaining hover, selection, ray visibility
and pending-frame cancellation coverage.

`flight_preview_entries.test.js` bundles both flight control/integration HTML
fixtures against current application exports and checks Vite’s explicit app entry.
Run `npm run test:flight-previews`; production prebuild runs it as well.

`inventory_asset_request.test.js` checks material list loading, request and body
timeouts, navigation cancellation and failure handling. It uses synthetic requests
and verifies a stalled connection cannot leave the inventory loading indefinitely.

inventory_asset_tree.test.js verifies stable leaf identities, shared nested
folders, deterministic folder-first sorting, duplicate names, empty categories
and regrouping without changing preview IDs. Catalog persistence/validation and
database folder round-trips are tested by the owning asset/data services.

Inventory tree tests include empty saved folders, nested parents and asset moves.

Inventory tree action tests exercise confirmation/cancellation, scoped folder
rename requests, successful refresh, draft protection and nonempty-folder errors.

Details rename tests exercise model/folder pencil actions, scoped save requests,
revision conflicts, cancellation and draft protection, and verify the tree no
longer exposes Rename.

Details deletion tests verify adjacent pencil/trash icons, no mutation until
inline confirmation, cancellation, draft protection and mutually exclusive forms.

Inline rename tests verify header replacement, right-hand green check/red X order,
hidden pencil/trash controls, Escape cancellation and preserved conflict drafts.

Catalog control tests cover the move selector’s check/X actions, root and folder
choices, cancellation without saving, and disabled controls during a move.

inventory_animation.test.js covers morph looping, transform framing isolation,
first-clip selection, static assets and mixer disposal. It also verifies legacy
specular/glossiness texture assignment, UV/color spaces and shader integration
against the installed Three.js chunks.

inventory_camera.test.js includes centimeter and millimeter assets, portrait and
landscape views, with model-only framing and explicitly enabled meter references.

inventory_import.test.js covers RAR-only server discovery, direct-model local
choices, original envelope preservation, and rejected inspection results/errors.

# Dense pattern proposals

`component_proposal.test.js` also checks shared material-pin collection for a
compact 809-instance `place-pattern` proposal, full SDK replay and missing-pin
rejection. SDK and AI-owned recipe tests cover atomic expansion and undo/redo.

`live_grass_optimization.test.js` is opt-in with `FRACTO_TEST_RUNTIME_BASE` pointing
to a published-file server's `/component-runtime` prefix. It compares original and
optimized grass releases through HTTP, decoding all buffer views with the same
Meshopt decoder bundled in the viewer. Every geometry/animation/image byte and
all clip, material and calibration metadata must match.

`component_section_content.test.js` covers visible-first playback, deferred distant
materials, shared prototype lifetime, synchronized animation for late sections,
patrol/shadow selection bounds, and cancellation during a model load.

`component_stage_reveal.test.js` covers synchronized material/shadow reveal ramps,
retained alpha masks and specular/gloss shader adapters, exact material restoration,
and temporary-resource cleanup. `games_play_grass.test.js` also checks that arrival
fades animate before initial content readiness and restart at zero after idle gaps.

`component_variant_selection.test.js` covers single-selection toggling, switching
variants, restoration of the base, stale-base errors and exclusion from authored
history. `component_stage_animation.test.js` checks independent clip rates even
when instances share a source. `live_component_variant.test.js` is opt-in with
`FRACTO_TEST_COMPONENT_VARIANT=1`: it reads the saved grass strip and actual ladybug
rig through service endpoints, compares patrol and walk-bone transforms for all
20 insects in base/zoomies/base modes, and verifies the saved revision and scene
remain unchanged. It performs no component writes.

`live_sparse_grass_animation.test.js` is opt-in with `FRACTO_TEST_SPARSE_GRASS=1`.
It reads the saved grass strip and the actual sparse-grass clip through service
endpoints, checks all 140 objects retain explicit native 1× clocks, and compares
all local rig/morph poses against native-time playback while the component clock
remains 0.125×. It checks the saved scene and revision are unchanged by the test.

`auto_pilot.test.js` checks the default orbit over full circuits at 30/60/120 Hz,
smooth capture, live definition/sampler replacement, malformed plans, physical
look-stick isolation despite remapping, recentering, engagement/disengagement,
input disconnection, hidden-tab suspension and simulation cleanup. Run with
`npm run test:autopilot`.

`admin_mesh_levels.test.js` checks server-owned local saves, read-only remote views, refresh/draft behavior and pending-operation edit barriers.

`admin_mesh_onboarding.test.js` verifies the local invitation and join workflow, narrow approval payloads, one-use-code display and edit barriers while membership is pending.

`tiles_upload_cors.test.js` also verifies HTTP lab worker UUID v4 generation, stable identity across work requests, independent document identities, and the native secure-context UUID path.

The same tests execute the HTTP mesh worker with no Web Crypto in its global scope, compare source checksums and decompressed mesh bytes with the SDK native path, and check HTTP-capable worker feature detection.

Mesh transport tests verify bounded claim waits preserve document identity, and generator tests verify pausing a queued claim aborts promptly without starting a tile.
