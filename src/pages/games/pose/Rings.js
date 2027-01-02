/**
 * The circles by which a joint is turned, for a hand (HandStage.js) and for an upper body (SignStage.js).
 */
import * as THREE from "three";

const TURN = 0.45; // degrees for each pixel along a ring that is seen from its edge

/**
 * Of a ring the far half is pale: otherwise two that stand square to each other can look the same. `reach`: { value: Vector2 }, the
 * part of the circle, in radians from its own x axis, that the joint can go; the rest is only a shadow of itself.
 */
export function ring_material(material, reach = null) {
  material.onBeforeCompile = (shader) => {
    const more = reach ? "varying float round_it;\n" : "";
    if (reach) shader.uniforms.reach = reach;
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        `${more}varying float nearer;\nvoid main() {${
          reach ? "\n round_it = atan(position.y, position.x);" : ""
        }`,
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
          nearer = (mvPosition.z - modelViewMatrix[3].z) / length(modelMatrix[0].xyz);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        `${more}${reach ? "uniform vec2 reach;\n" : ""}varying float nearer;\nvoid main() {`,
      )
      .replace(
        "#include <opaque_fragment>",
        `#include <opaque_fragment>
          gl_FragColor.a *= mix(${reach ? "0.3" : "0.16"}, 1.0, smoothstep(-0.12, 0.04, nearer));
          ${
            reach
              ? "if (round_it < reach.x - 0.02 || round_it > reach.y + 0.02) gl_FragColor.a *= 0.13;"
              : ""
          }`,
      );
  };
  return material;
}

/** Degrees by which the pointer has turned a ring on its way from `was` to `at`, both in pixels. */
export function degrees_along({
  at,
  was,
  middle,
  axis,
  size,
  camera,
  on_screen,
}) {
  const sight = middle.clone().sub(camera.position).normalize(),
    facing = axis.dot(sight),
    [cx, cy] = on_screen(middle);
  if (Math.abs(facing) > 0.35) {
    const angle = ([x, y]) => Math.atan2(y - cy, x - cx);
    let by = angle(at) - angle(was);
    if (by > Math.PI) by -= 2 * Math.PI;
    if (by < -Math.PI) by += 2 * Math.PI;
    return THREE.MathUtils.radToDeg(by) * Math.sign(facing);
  }
  // seen from its edge: the way its near side goes
  const front = middle.clone().addScaledVector(sight, -size),
    going = axis.clone().cross(sight).negate().multiplyScalar(size),
    [ax, ay] = on_screen(front),
    [bx, by] = on_screen(front.clone().add(going)),
    long = Math.hypot(bx - ax, by - ay) || 1;
  return (
    (TURN * ((at[0] - was[0]) * (bx - ax) + (at[1] - was[1]) * (by - ay))) /
    long
  );
}
