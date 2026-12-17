# Mesh flight (in development)

GPU flight over the complex plane for the Games "test" page. Plan and decisions:
root `docs/mesh-flight-plan.md`, ADR-0020 and ADR-0021. The play page and its
ray-traced `flight/` renderer are not changed by anything here; this folder only
imports from them.

## Step 1: flight harness (2026-12-17)

- `MeshFlightInteractive.jsx` is one flight session, wired like
  `GamesPlayInteractive.jsx`: the same controller input, flight controls,
  dynamics, autopilot (off at start here) and `GamesPlayControls` dashboard,
  with `MeshFlightScene` in place of the ray-traced canvas.
- `MeshFlightScene.jsx` is a full-area WebGL canvas with a frame counter
  (frames/s; mean, worst and CPU ms per frame; altitude; grid level; draw calls
  and triangles) and an error message with Retry.
- `MeshFlightRuntime.js` owns the three.js renderer and the animation-frame
  loop. It reads the flight state each frame without React updates, reports
  statistics twice a second and disposes everything on destroy.
- `MeshFlightCamera.js` converts the flight state to a camera basis using the
  play page's `create_flight_projection`, so heading, pitch, bank and look
  offsets behave identically (60° vertical field of view; no fish-eye yet).
- `MeshFlightGrid.js` places the reference grid. `MeshFlightMeter.js` is the
  frame counter.

Render space: x is real/east, y is up, z is south, and every length is divided
by the flight altitude, so the eye is always at (0, 1, 0). Precision, clip
planes and haze are therefore the same at every altitude. Positions that need
double precision (grid offsets now, tile offsets later) are computed on the CPU.

The grid follows tile boundaries: a level-L tile is 2^(2-L) wide, the coarse
cells are the level whose tiles are between one and two altitudes wide, and the
next level fades in while descending. Ground outside |re|, |im| ≤ 2 is darker.
Haze uses the play page's haze setting and formula.

Not here yet: terrain meshes, height scaling and the horizon variable, the
above/beneath relief setting, level selection, collisions, night flight,
fish-eye, the porthole and cinema casings.

Tests: `npm run test:mesh-flight` (`test/mesh_flight_harness.test.js`) covers
the camera basis, grid placement including deep zoom, and the frame meter.
