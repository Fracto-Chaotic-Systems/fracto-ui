# UI text and translation

`AdminText` registers portable mesh generation/profile errors, per-tile source
and geometry validation failures, and the original-preserving recovery count.
It also registers metadata-scan and receipt-check phase labels and the trusted
receipt/full source validation counters.

The component-stage text catalog includes Stage/Construction document view
controls, Read/Edit labels, empty-state guidance and shared-save instructions.

GamesText's `CONSTRUCTION_TEXT` registers floor, placement, transform, selection,
scatter/exclusion and construction load/validation/conflict messages.

GamesText's `MATERIAL_TEXT` registers search, metadata readiness, dimensions/unit/
axis/placement labels, form guidance, pagination and save/conflict messages.

Games groups **materials**, **components**, and **areas** under
**models**, with **all materials**, **all components**, and **all areas**
page titles. Materials replaces the former ingredients label. The `games/inventory` and
`games/inventory_title` text keys remain stable.
The former Inventory introductory message and its unused text key are removed.
`COMPONENT_STAGE_TEXT` in GamesText supplies the component construction action,
draft controls, stage navigation guidance and graphics error/retry labels.
It also registers component save/load, history, saved-list and conflict/discard
messages. Persistence and history labels use the same stable stage namespace.

AdminText also registers AI server-health and repository labels.

The modules in this directory define the user-facing text for the major UI
areas. Each exports stable text-key constants and an `APP_*_TEXT` map from
those keys to the current English strings. Components use the constants rather
than embedding the strings, which keeps wording centralized and gives future
translations consistent identifiers.

`TilesText.jsx` also defines the **transform** sidebar label and **mesh
transforms** page title for the Tiles mesh transform scaffold.
Its `MESH_MAP_TEXT` catalog supplies map status, retry, level selection and
coverage-table labels.
The mesh coverage table includes localized shade, level, tile count, mesh count
and can do column labels.

## Files

- `AdminText.jsx` contains admin navigation labels, Reference and Social page
  messages, commit and status labels, and admin logs text.
- `AssetsText.jsx` contains labels and help text for the Assets area, including
  image and video generation, gallery, lore, detector, simulator, and seed
  surveys pages.
- `DataText.jsx` contains Data navigation, query and database labels, and
  MySQL/AWS settings and status text.
- `GamesText.jsx` contains Worlds and WordNet labels and messages, plus the MIDI and media catalog labels and `MUSIC_TEXT` labels (the MIDI player) for
  controls, status, errors, file warnings and track timeline/zoom/selection labels, follow-playhead controls, held/sustained
  legends, event-lane text and mixer control/reset labels. Diagnostic engine messages are
  mapped to catalog text before display.
- `NavigatorText.jsx` contains canvas navigator labels, rendering-strategy
  descriptions, coverage messages, and related help text.
- `RootText.jsx` contains shared navigation, menus, forms, and log viewer text
  such as the Study sidebar's bailiwicks and bifurcations dividers, search,
  timestamps, relative-time labels, and empty/error messages.
- `StudyText.jsx` contains Study section names (including the `full map`
  sidebar label), scientific controls and labels,
  and messages for magnitudes, orbitals, meridians, circuitry, detection,
  minibrots, nodes, and related views.
- `TilesText.jsx` contains Tiles navigation and text for tile generation,
  automation, benchmark/test controls, progress, and results.
- `WelcomeText.jsx` contains the welcome title and its sign-in, access-state,
  and other welcome-page messages.

## How text is declared and used

Each module gives keys a namespaced string value, usually built from a domain
prefix such as `study` or `admin`, followed by a descriptive name. For example:

```jsx
export const KEY_ADMIN_REFERENCE_LOADING = "admin/reference_loading";

export const APP_ADMIN_TEXT = {
  [KEY_ADMIN_REFERENCE_LOADING]: "loading reference documents...",
};
```

The actual modules build these key strings from constants to reduce typos.
Components import the relevant key and request its current string with
`AppText.get(KEY_ADMIN_REFERENCE_LOADING)`. Keys are independent of the
displayed wording; changing a translation should not require changing the key
or all of its callers.

At startup, `App.jsx` merges the `APP_*_TEXT` maps and passes the result to
`AppText.initialize`. `AppText` stores that map and returns the value for a key
through `get`. Today the merged map contains one English set of strings: there
is no locale selection, fallback chain, pluralization, or parameter-formatting
system yet. A missing key currently returns `undefined`, so new entries should
be added to the relevant map before their keys are used.

## Keeping the text ready for translation

- Put new visible words, button labels, accessibility labels, status messages,
  and help text in the text module for their UI area. Use `AppText.get` in the
  component instead of writing the English sentence directly in JSX.
- Keep keys stable, descriptive, and locale-independent. Use the key to name
  the meaning or context, not to duplicate the English sentence.
- Give text with different meaning or context different keys, even when the
  current English wording happens to match. This lets translations vary
  naturally by context.
- Keep complete phrases together where possible. Avoid building sentences by
  concatenating translated fragments; word order can differ between
  languages. If a string needs variable values or plural forms, record that
  need explicitly so a future message-formatting layer can handle it.
- When adding a locale system, provide equivalent maps keyed by these same
  identifiers, select the active map before `AppText.initialize`, and define a
  deliberate missing-key fallback. Locale-specific variants should live in
  separate translation resources rather than changing component logic.

`AppText` is currently a simple lookup layer, not a complete internationalized
text engine. The key-and-map structure prepares the UI for translated catalogs
while leaving locale negotiation and advanced language rules for a later
implementation. It also does not guarantee that every visible string has
already been extracted; move hardcoded UI copy into the appropriate map when
editing or translating those components.

TilesText exports MESH_OPERATION_TEXT for transform headings, controls, progress and recoverable errors; count and level are substituted in the operation title.

AssetsText terrain labels include minimum-resolution input, effective cached resolution, cache hits, missing coverage and display-budget fallback notices.

Terrain controls identify the base minimum separately from nearby detail; the status reports refined patches, fine level, loading and parent fallback.

MUSIC_TEXT also owns instrument choices, original/effective assignment labels, bank/program history, unsupported-source help and assignment errors.

## Instrument export copy

`AdminText.jsx` registers instrument export labels, phases, errors and receipt
text in `APP_ADMIN_TEXT`, addressed through `INSTRUMENT_TRANSFER_TEXT`. Rendered
errors use allowlisted messages rather than raw server details.

`GamesText.jsx` registers `COMPONENT_PLANNER_TEXT` for the component stage's
conversation, planning/preparation/Apply phases, preview controls, material gaps,
catalog alternatives and recoverable failures. Model/catalog prose is rendered
as plain React text, never interpreted as markup or code.

`CONSTRUCTION_MEMORY_TEXT` registers explicit memory review, scope, persistence
status, inspect/edit/enable/delete and guidance-budget messages. Local pattern
titles and instructions are rendered as plain text.

# Component playback text

The games component-stage catalog includes the authored **Animation speed (×)**
label and help describing persistence, 0–10 limits, pause, Save and undo/redo.

`MESH_LEVEL_TEXT` describes local server level editing, paused/active ownership, peer reachability and coordination failures; paired-assignment controls are retired.

`MESH_ONBOARDING_TEXT` contains invitation, reachable-address, identity verification, join approval/cancellation and durable membership recovery labels.

TelemetryText.js contains the shared recording/retention and observation-loss copy for telemetry overview, trace inspection and transport status. It is plain JavaScript so transport tests do not require a JSX loader.
