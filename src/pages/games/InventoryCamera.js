import { Vector3 } from "three";

export function inventory_camera_target(size, reference) {
  return new Vector3(
    reference && Math.max(size.x, size.y, size.z) <= 2 ? 0.3 : 0,
    size.y / 2,
    0,
  );
}

// Fit projected box corners rather than a sphere, which wastes space for flat
// grass cards and ground patches. Reference objects retain their real scale.
export function inventory_camera_position(
  size,
  target,
  aspect,
  fov,
  reference,
) {
  const direction = new Vector3(1, 0.65, 1.15).normalize();
  const right = new Vector3()
    .crossVectors(new Vector3(0, 1, 0), direction)
    .normalize();
  const up = new Vector3().crossVectors(direction, right);
  const vertical = Math.tan((fov * Math.PI) / 360),
    horizontal = vertical * aspect;
  const span = Math.max(size.x, size.y, size.z, 0.000001);
  let distance = span * 0.01;
  const include = (x, y, z) => {
    const point = new Vector3(x, y, z).sub(target),
      depth = point.dot(direction);
    distance = Math.max(
      distance,
      depth + Math.abs(point.dot(right)) / horizontal,
      depth + Math.abs(point.dot(up)) / vertical,
    );
  };
  for (const x of [-size.x / 2, size.x / 2])
    for (const y of [0, size.y])
      for (const z of [-size.z / 2, size.z / 2]) include(x, y, z);
  if (reference) {
    for (const y of [0, 1]) include(-0.8, y, 0);
    for (const x of [0.85, 1.85])
      for (const y of [0, 1]) for (const z of [-0.5, 0.5]) include(x, y, z);
  }
  return target
    .clone()
    .addScaledVector(direction, distance * 1.12 + span * 0.01);
}

/**
 * A close-up of a head: from in front and slightly to one side. `head` is the
 * head joint (base of the skull), `above` the height from it to the model's top.
 */
export function inventory_head_view(head, above, aspect, fov) {
  const height = Math.max(above, 0.001);
  const target = new Vector3(head.x, head.y + height * 0.4, head.z);
  const half = Math.tan((fov * Math.PI) / 360) * Math.min(1, aspect);
  const position = new Vector3(0.35, 0.06, 1)
    .normalize()
    .multiplyScalar((height * 1.25) / half)
    .add(target);
  return { target, position };
}
