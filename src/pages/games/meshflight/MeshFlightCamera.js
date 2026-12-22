import {
  create_flight_projection,
  DEFAULT_FLIGHT_VERTICAL_FOV_DEG,
} from "../flight/FlightProjection.js";

// Render space: x = real/east, y = up, z = south (minus imaginary). Lengths are
// in flight altitudes and the eye is always at (0, 1, 0), so precision and the
// clip planes are the same at every altitude.
// A hand-written camera matrix must be marked dirty for every change of pose.
export function apply_mesh_flight_camera(camera, state) {
  const { right: r, up: u, forward: f } = mesh_flight_camera(state);
  camera.matrix.set(
    r[0],
    u[0],
    -f[0],
    0,
    r[1],
    u[1],
    -f[1],
    1,
    r[2],
    u[2],
    -f[2],
    0,
    0,
    0,
    0,
    1,
  );
  camera.matrixWorldNeedsUpdate = true;
}
const axis = (vector) => [vector.re, vector.up, -vector.im];

/** Camera basis for the play page's craft-following view, in render space. */
export function mesh_flight_camera(state) {
  const projection = create_flight_projection(state, {
    width_px: 1,
    height_px: 1,
  });
  return {
    right: axis(projection.right),
    up: axis(projection.up),
    forward: axis(projection.forward),
    vertical_fov_deg: DEFAULT_FLIGHT_VERTICAL_FOV_DEG,
  };
}
