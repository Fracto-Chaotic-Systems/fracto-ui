const fraction = (value) => value - Math.floor(value);

/**
 * Reference grid on the complex plane, drawn on tile boundaries.
 * A level-L tile is 2^(2-L) wide. The coarse cell is the level whose tiles are
 * between one and two altitudes wide; the next level fades in with `blend` so
 * the grid changes continuously while climbing or descending.
 * Offsets are computed here in double precision; the shader only sees values
 * near the eye.
 */
export function mesh_flight_grid(state) {
  const altitude = state.altitude_world;
  if (!Number.isFinite(altitude) || altitude <= 0)
    throw new RangeError("Mesh flight grid needs a positive altitude");
  const exact = 2 - Math.log2(altitude);
  const level = Math.floor(exact);
  const cell = 2 ** (2 - level);
  return {
    level,
    blend: exact - level,
    // Render units (altitudes) to coarse cells.
    scale: altitude / cell,
    offset_x: fraction(state.position_re / cell),
    offset_z: fraction(-state.position_im / cell),
  };
}
