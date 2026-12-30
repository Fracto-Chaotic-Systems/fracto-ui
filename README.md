# fracto-ui

Server Awareness includes a lazy React Flow telemetry tab for This server: rectangular entities/logical volumes/data structures, dashed API/payload routes and correlated event/error/action drill-down. Hidden tabs and paused views release live subscriptions. See root docs/telemetry-visualization-validation.md for bounds and acceptance evidence.

This service initializes opt-in Node telemetry at its HTTP entry point and uses
explicit SDK transport wrappers for outbound calls. Root supplies private scoped
credentials; request/child activity records preserve originating trace context.
See the root checkout's `docs/server-telemetry.md` for enablement, retained error
queries and coverage limits. Application response bodies are unchanged.

The Servers panel uses the Mesh v3 protocol through the admin service to
compare mesh inventories and transfer files. It shows comparison progress,
conflict examples, and file and byte counts. Metadata previews use the index.
If a server checks files during preview, the panel shows source validation
progress. Only ready meshes can be copied. Servers validate files against
the numerical source tiles or reuse a matching validation receipt.
Connection failures retry safe operations and show actionable codes plus the
failed phase. **Stop mesh sync** requests cancellation and continues polling
until cleanup finishes; completed transfers and validation receipts remain usable
on the next preview. Deploy matching SDK, tiles, admin and UI revisions together.
Updated peers use bounded transfer batches and overlap source preparation with
destination writes. The panel shows acknowledged mesh files per second during
sync; older peers use compatible single-file calls.

Assets inventory uses a transport-only `/api/asset/environment-catalog` proxy to the
asset service. Imports, catalog files and conversion belong to that service;
database access belongs to the data service. Both Vite and this UI's static
`scripts/serve_ui.js` use the same streaming proxy with bounded upstream timeouts.

React and Vite user interface for exploring Fracto services, tiles, assets, studies, and administrative status. The standalone development UI defaults to port 3006 and discovers backend ports through admin. Compose development uses port 3106; proxied deployments use same-origin service routes.

## Development entry

The [structured feature catalog](src/features/README.md) documents all current
routes/sidebar destinations and checks them against source registrations. Run
`npm run check:catalog` or `npm run test:catalog`; the check also runs before
`npm run build`. The catalog is reference metadata for future AI seeding, not a
runtime navigation replacement or a persisted knowledge bundle.

The Compose development UI is at `http://localhost:3106/` (the standalone
default is port 3006). In authentication bypass mode, click anywhere on the
title screen to reveal the entry panel, then click its **the atlas of chaos**
button to enter the app. The initial title screen is intentional, not a loading
failure. **tiles → transform** opens the mesh transforms workspace.

## Repository layout

This is an independent Git repository expected at `fracto/servers/fracto-ui/`. Shared SDK imports and catalog source checks rely on the surrounding Fracto checkout and sibling services. Backend origins come from runtime service-port discovery rather than `config/network.json`.

Commit UI files from this repository. Commit shared constants, network configuration, supervisor scripts, and SDK changes from the root repository.

## Requirements

- Node 22, the validated runtime.
- The root Fracto repository and its shared configuration files.
- Backend services required by the feature being used:
  - data server on port 3002;
  - asset server on port 3003;
  - tile server on port 3004;
  - admin server on port 3005.
- A modern browser with JavaScript and local storage enabled.

The UI uses native ES modules and React 19.

## Flight instrument dependency

`flight-indicators` is pinned to **1.1.0** in the UI manifest and lockfile. It is
MIT licensed, has no runtime dependencies, and declares React/ReactDOM >=18 and
Node >=18. Compatibility was verified with React/ReactDOM 19.2.4 and Vite 7.3.6:
both ESM and CommonJS rendering tests, the production application build, a
production bundle of the six-instrument fixture, and browser mounting, value
updates, and remounting in React StrictMode.

Run `npm run test:flight-indicators` for the automated checks. The separate
development fixture at `/scripts/flight_indicators_smoke.html` uses synthetic
values and is documented in [scripts/README.md](scripts/README.md). The gameplay
page places selected instruments around the controller, subscribed to a per-game
flight-state store with explicit units and preview/live/unavailable status.
Gameplay runs a simple time-based flight model driven by mapped controller
commands, starting in level flight at 90 knots and 2500ft. Instrument readings
update live; leaving the page stops the loop and returning starts a new flight.
Settings → **instruments** persists visibility, size, side placement, supported
units, display ranges, and animation independently of telemetry.

## Installation

From the root repository:

```powershell
npm ci --prefix servers/fracto-ui
```

Or from this directory:

```powershell
npm ci
```

## Starting the UI

Preferred full-system startup from the root repository:

```powershell
npm run start:check
npm start
```

The root startup process updates all repositories before launching services. It also requires a current compiled tile index; build that separately when instructed:

```powershell
npm run tiles:index
```

Start only the UI through the root launcher:

```powershell
node scripts/launch_service.js fracto-ui
```

For isolated UI development from this directory:

```powershell
npm run dev
```

Open `http://127.0.0.1:3006/` after Vite reports that it is ready. The Vite server binds to all interfaces (`host: true`), so do not expose it to an untrusted network. Stop the process with Ctrl+C.

## Application areas

The top-level router provides these browser routes:

- `/admin`: service status, versions, logs, and administrative settings.
- `/data`: database overview, backups, logs, and data settings.
- `/assets`: image rendering, gallery, lore, video, and asset tools.
- `/tiles`: tile status, inspection, generation, coverage, and logs.
- `/games`: world-theme mappings and notes, MIDI music playback and track inspection, and a WordNet abstract-noun tree with synset definitions. Overview, Settings, and Status remain blank.
- `/study`: minibrots, points, meridians, fields, circuitry, and other fractal studies.
- `/`: minimal Fracto landing page.

`src/App.jsx` initializes application text and settings, builds the navigation menu, and registers these routes. `src/main.jsx` mounts the application using `BrowserRouter`.

## Source organization

- `src/pages/`: top-level areas and their feature components.
- `src/navigator/`: interactive fractal navigation and viewport controls.
- `src/backend/`: browser-side clients for the data, asset, and tile services.
- `src/settings/`: setting definitions and defaults for application areas.
- `src/text/`: labels and other application text keyed by feature.
- `src/utils/render/`: fractal raster, coverage, color, orbital, and chart rendering.
- `src/utils/ui/`: reusable controls, layouts, dialogs, tables, and styling helpers.
- `src/chart/`: Chart.js integrations.
- `src/forms/`: configuration-oriented form definitions.
- `public/`: files copied directly into the Vite build.

The codebase uses a mix of class components and functional components. Styling is primarily implemented with `styled-components`, Emotion, and Material UI.

## Backend communication

Most backend clients derive a service URL by replacing port 3006 in `window.origin` with the target service port. Some components instead use hardcoded `localhost` URLs, while raster rendering derives the hostname from `window.location.host`.

As a result:

- all services normally need to run on the same machine or hostname as the UI;
- accessing the UI remotely may not work for features that call `localhost`;
- serving the UI on a port other than 3006 can prevent origin replacement from selecting the correct backend;
- backend CORS settings must permit the UI origin;
- there is no Vite development proxy or centralized runtime API-origin setting.

`src/backend/TilesBackend.jsx` also imports the root `config/network.json` and can upload generated point data to the configured `fracto-prod` endpoint. That operation changes remote state and should only be used with the intended environment configuration.

## Browser state

`src/AppSettings.jsx` initializes settings from feature definitions and stores settings marked `persist` in browser `localStorage`. This includes the selected page and other user preferences.

If stale settings cause unexpected behavior, clear local storage for the port 3006 origin in the browser developer tools and reload the page. Object and array settings larger than 1,000 serialized characters are intentionally not persisted.

## Production build

Create the static bundle from this directory:

```powershell
npm run build
```

Output is written to `dist/`, which is ignored by Git. Preview the generated bundle locally with:

```powershell
npm run preview
```

The current repository defines build and preview commands but does not include a production hosting or deployment configuration. Because it uses `BrowserRouter`, a production web server must return `index.html` for application routes such as `/tiles` and `/study`.

## Validation

Run the UI-specific checks from this directory:

```powershell
npm run lint
npm run build
```

Run the shared baseline from the root repository:

```powershell
npm run check
npm run start:check
```

For a manual smoke test, start the full system and verify that `http://127.0.0.1:3006/` loads, navigation changes routes, and the relevant backend-driven pages return data.

Focused Node test commands are available: `npm run test:auth`, `npm run test:commits`, `npm run test:reference`, `npm run test:servers`, `npm run test:automation`, and `npm run test:audio`. They cover application logic and selected component behavior, rather than a full browser session. After changing routing, browser state, or backend integration, also smoke-test the affected page with the required services running. A production build validates bundling, not live backend availability or interaction.

## Troubleshooting

- **Vite exits during supervised startup:** run `npm run build` in this repository to expose import or syntax errors, then inspect the root UI log.
- **Port 3006 is already in use:** stop the existing UI process before running the supervisor or isolated development server.
- **A page loads but has no data:** verify the corresponding backend health endpoint and inspect the browser console and network panel.
- **Remote browser access partially fails:** look for requests targeting `localhost`; several components do not yet derive every service URL from the UI hostname.
- **Shared import cannot be resolved:** restore this repository to `fracto/servers/fracto-ui/` and verify root configuration files exist.
- **Tile views report cache errors:** run `npm run tiles:index` from the root and restart the tile service.
- **Unexpected saved UI state:** clear local storage for the UI origin and reload.
- **Startup update is blocked:** commit, stash, or revert tracked changes in this repository.

When supervised by the root process, Vite output is appended to `logs/fracto-ui-log-YYYY-MM-DD.txt` in the root repository.

Vite dependency pre-bundling starts from `index.html` explicitly. Development
HTML previews remain available on demand; generated test report HTML is not
scanned at startup. Prebuild bundles the two flight control/integration previews
to catch removed imports before they break development dependency scanning.

## Server configuration tab

Servers has a **config** tab for active/saved/default environment values and per-service differences. Editing is available only for **This server**, with automatic access under the existing anonymous lab sync policy, or administrator access outside lab mode; no browser pairing is required. Drafts stay in memory, secrets are write-only, and validation precedes saving. Live changes require service acknowledgments; other settings show restart requirements and the host command. Remote selections allow redacted inspection by verified lab peers automatically; authenticated deployments retain administrator access and target opt-in. They offer an open-server link. Ports, mounts, membership and build values retain their deployment/domain workflows.

The Vite plugin and static server expose redacted build-environment metadata to the private configuration adapter. Deploy root/SDK, admin, tiles and UI together. Root `deploy/SERVER_CONFIGURATION.md` documents access, persistence and HTTP contracts.

## Test prerequisites

Install this repository's development dependencies on the OS running the tests:

```powershell
npm ci --include=dev
node scripts/check_test_dependencies.js
```

The JSX tests require the explicitly declared esbuild compiler, React, and the
matching SDK checkout. A production-only dependency install cannot run them.
The root `npm run check` invokes this repository's declared dependency preflight
before starting tests; missing packages and incompatible native compilers are
reported with a concrete reinstall command. Node modules built for Docker/Linux
must be reinstalled for a native Windows test run.

Browser mesh workers support HTTP lab origins with cryptographic UUID generation and pure JavaScript SHA-256 hashing; no generator account is needed when the server lab policy allows workers. Membership, level assignments and lease ownership remain server-enforced.
