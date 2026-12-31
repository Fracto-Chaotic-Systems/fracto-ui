import * as THREE from "three";
import { FlightStream } from "./MeshFlightStream.js";
import MeshFlightTerrain from "./MeshFlightTerrain.js";
import { flight_haze_density } from "../flight/FlightAtmosphere.js";
import { apply_mesh_flight_camera } from "./MeshFlightCamera.js";
import { mesh_flight_grid } from "./MeshFlightGrid.js";
import { create_frame_meter } from "./MeshFlightMeter.js";

// Same sky and horizon colors as the play page's frame coloring.
const SKY = [145 / 255, 190 / 255, 222 / 255];
const HORIZON = [205 / 255, 220 / 255, 230 / 255];
const PLANE_RADIUS = 2000; // altitudes
// Without haze the plane still has to fade out before its edge.
const MIN_HAZE_DENSITY = 4e-6;

const VERTEX = `
varying vec2 v_xz;
void main() {
  v_xz = position.xz;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  // Depth-test the fallback grid at the far plane, even below zero relief.
  gl_Position.z = gl_Position.w;
}`;
const FRAGMENT = `
uniform float u_scale;
uniform float u_blend;
uniform float u_haze;
uniform float u_altitude;
uniform vec2 u_offset;
uniform vec2 u_camera;
uniform vec3 u_horizon;
varying vec2 v_xz;
float grid(vec2 cells) {
  vec2 width = max(fwidth(cells), vec2(1e-6));
  vec2 distance_px = abs(fract(cells + 0.5) - 0.5) / width;
  float line = 1.0 - min(min(distance_px.x, distance_px.y) / 1.5, 1.0);
  return line * (1.0 - smoothstep(0.2, 0.5, max(width.x, width.y)));
}
void main() {
  vec2 cells = v_xz * u_scale + u_offset;
  float line = max(grid(cells), 0.6 * u_blend * grid(cells * 2.0));
  vec3 color = mix(vec3(0.33, 0.31, 0.21), vec3(0.93, 0.90, 0.78), line);
  // Outside the tiled square |re|, |im| <= 2.
  vec2 world = u_camera + vec2(v_xz.x, -v_xz.y) * u_altitude;
  if (max(abs(world.x), abs(world.y)) > 2.0) color *= 0.55;
  // Squared slant distance in altitudes, as the play page's haze.
  float transmission = exp(-u_haze * (dot(v_xz, v_xz) + 1.0));
  gl_FragColor = vec4(mix(u_horizon, color, transmission), 1.0);
}`;

/** GPU flight harness: craft-following camera over a reference grid. */
export function start_mesh_flight_scene(
  canvas,
  flight_state,
  {
    on_error = () => {},
    on_frame,
    on_stats = () => {},
    environment = { window, document },
  } = {},
) {
  const { window: target_window, document: target_document } = environment;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
  } catch (error) {
    on_error(error);
    return { resize() {}, set_haze() {}, destroy() {} };
  }
  renderer.setClearColor(
    new THREE.Color().setRGB(...SKY, THREE.SRGBColorSpace),
  );
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, PLANE_RADIUS * 4);
  camera.matrixAutoUpdate = false;
  const uniforms = {
    u_scale: { value: 1 },
    u_blend: { value: 0 },
    u_haze: { value: MIN_HAZE_DENSITY },
    u_altitude: { value: 1 },
    u_offset: { value: new THREE.Vector2() },
    u_camera: { value: new THREE.Vector2() },
    u_horizon: { value: new THREE.Vector3(...HORIZON) },
  };
  const geometry = new THREE.BufferGeometry();
  const r = PLANE_RADIUS;
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(
      new Float32Array([-r, 0, -r, -r, 0, r, r, 0, r, r, 0, -r]),
      3,
    ),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: THREE.DoubleSide,
  });
  const plane = new THREE.Mesh(geometry, material);
  plane.frustumCulled = false;
  plane.renderOrder = 1;
  scene.add(plane);
  let terrain = null,
    stream = null;
  const viewSize = { width: 0, height: 0, haze: 0 };
  const clear = () => {
    if (terrain) {
      scene.remove(terrain.group);
      terrain.dispose();
    }
    terrain = stream = null;
  };

  const meter = create_frame_meter();
  let active = true,
    frame = null,
    sized = false;
  let drewFrame = false;
  const draw = (time) => {
    frame = null;
    if (!active) return;
    if (sized && !target_document.hidden) {
      const started = target_window.performance.now();
      const state = flight_state.get_snapshot();
      apply_mesh_flight_camera(camera, state);
      const grid = mesh_flight_grid(state);
      uniforms.u_scale.value = grid.scale;
      uniforms.u_blend.value = grid.blend;
      uniforms.u_offset.value.set(grid.offset_x, grid.offset_z);
      uniforms.u_altitude.value = state.altitude_world;
      uniforms.u_camera.value.set(state.position_re, state.position_im);
      viewSize.haze = uniforms.u_haze.value;
      if (stream) stream.update(state, viewSize, time);
      else terrain?.update(state, viewSize.haze);
      // The first grid shader can block the main thread while plans arrive.
      // Give the initial destination a short head start, never delay a
      // subsequent frame or wait on a slow service to show the grid.
      if (
        !drewFrame &&
        stream?.focusTask &&
        started - stream.start < 50
      ) {
        frame = target_window.requestAnimationFrame(draw);
        return;
      }
      renderer.render(scene, camera);
      drewFrame = true;
      if (stream?.visible.length && stream.first === null)
        stream.first = target_window.performance.now() - stream.start;
      on_frame?.(
        renderer.info.render.triangles,
        stream?.levels,
        stream?.governor.tier,
      );
      const report = meter.frame(
        time,
        target_window.performance.now() - started,
      );
      if (report)
        on_stats({
          ...report,
          flight: stream?.stats(state),
          altitude_world: state.altitude_world,
          grid_level: grid.level,
          draw_calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
        });
    } else {
      meter.reset();
      stream?.governor.resetTiming();
    }
    frame = target_window.requestAnimationFrame(draw);
  };
  const lost = (event) => {
    event.preventDefault();
    on_error(new Error("WebGL context lost"));
  };
  canvas.addEventListener("webglcontextlost", lost);
  frame = target_window.requestAnimationFrame(draw);
  return {
    connect(api, refresh) {
      clear();
      stream = terrain = new FlightStream(api, {
        initialView: () =>
          sized && !target_document.hidden
            ? { state: flight_state.get_snapshot(), size: { ...viewSize, haze: uniforms.u_haze.value } }
            : null,
        refresh,
        on_error,
        upload: (texture) => renderer.initTexture(texture),
      });
      scene.add(stream.group);
      plane.visible = true;
      return stream;
    },
    configure(options) {
      stream?.settings(options);
    },
    retry_tiles() {
      stream?.retry();
    },
    set_terrain(selection) {
      const next = selection?.placements?.length
        ? new MeshFlightTerrain(selection)
        : null;
      clear();
      terrain = next;
      plane.visible = !terrain;
      if (terrain) scene.add(terrain.group);
    },
    set_relief(side, peak, grey, pattern) {
      terrain?.set_relief(side, peak, grey, pattern);
    },
    height_at(re, im) {
      return terrain?.height_at(re, im) ?? null;
    },
    resize(width, height, pixelRatio) {
      sized = width > 0 && height > 0;
      if (!sized) return;
      renderer.setPixelRatio(
        pixelRatio ?? Math.min(2, target_window.devicePixelRatio || 1),
      );
      renderer.setSize(width, height, false);
      viewSize.width = width;
      viewSize.height = height;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    set_haze(percent) {
      uniforms.u_haze.value = Math.max(
        MIN_HAZE_DENSITY,
        flight_haze_density(percent),
      );
    },
    destroy() {
      if (!active) return;
      active = false;
      if (frame !== null) target_window.cancelAnimationFrame(frame);
      canvas.removeEventListener("webglcontextlost", lost);
      clear();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
}
