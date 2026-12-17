import {
  create_flight_projection,
  DEFAULT_FLIGHT_VERTICAL_FOV_DEG,
} from "../flight/FlightProjection.js";

// Render space: x = real/east, y = up, z = south (minus imaginary). Lengths are
// in flight altitudes and the eye is always at (0, 1, 0), so precision and the
// clip planes are the same at every altitude.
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
