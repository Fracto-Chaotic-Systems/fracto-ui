import { start_mesh_flight_scene } from "../src/pages/games/meshflight/MeshFlightRuntime.js";
import {
  create_flight_state,
  INITIAL_FLIGHT_STATE,
} from "../src/pages/games/flight/FlightState.js";
import {
  compile_flight_plan,
  DEFAULT_FLIGHT_PLAN,
} from "../src/pages/games/flight/FlightPlan.js";

// Reproducible low figure eight through the same area on either origin.
// Frame sampling is independent of the simulation clock.
export async function benchmark(
  canvas,
  api,
  capture = () => {},
  { width = 960, height = 540, haze = 25 } = {},
) {
  const flight = create_flight_state(INITIAL_FLIGHT_STATE);
  const route = compile_flight_plan({
    ...DEFAULT_FLIGHT_PLAN,
    center_re: -0.65,
    radius: 0.42,
    altitude_world: 0.13,
    period_seconds: 12,
  });
  const entry_state = {
    position_re: -0.65,
    position_im: 0,
    altitude_world: 0.13,
  };
  let latest, error;
  let peak = 0,
    measuring = false;
  const tiers = [0, 0, 0];
  const scene = start_mesh_flight_scene(canvas, flight, {
    on_frame: (triangles, levels, tier) => {
      if (measuring) {
        peak = Math.max(peak, triangles);
        tiers[tier]++;
      }
    },
    on_error: (e) => {
      error = e;
    },
    on_stats: (r) => {
      latest = r;
    },
  });
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const wait = async (ok) => {
    const start = performance.now();
    while (!ok()) {
      if (error || latest?.flight.errors || performance.now() - start > 90000)
        throw Error(JSON.stringify([String(error), latest]));
      await frame();
    }
  };
  try {
    scene.resize(width, height, 1);
    scene.set_haze(haze);
    scene.connect(api, () => {
      error = Error("inventory changed");
    });
    const configure = (mode, side = "beneath") =>
      scene.configure({ mode, side, angle: -8 });
    configure("3");
    await wait(() => latest?.flight.loaded >= 20);
    const first = latest.flight.first;
    if (first === null || latest.flight.gaps !== 12)
      throw Error("Unexpected baseline coverage");
    flight.update({ ...entry_state, camera_pitch_deg: -35 });
    configure("4");
    await wait(() => latest.flight.levels === "4");
    configure("auto");
    await wait(() => latest.flight.levels.includes("5"));
    await frame();
    capture(canvas, "fixed");
    scene.set_haze(0);
    await frame();
    capture(canvas, "clear");
    scene.set_haze(haze);
    if (canvas.width !== width || canvas.height !== height)
      throw Error("Wrong drawing buffer");
    const detail = new Set();
    const levels = new Set(),
      intervals = [];
    let last = await frame(),
      start = last;
    measuring = true;
    do {
      const t = (last - start) / 1000;
      flight.update({
        ...route({ elapsed_seconds: t, entry_state }),
        altitude_world:
          0.13 +
          ((1.3 * height) / 540 - 0.13) * Math.sin((t * Math.PI) / 12) ** 2,
      });
      const now = await frame();
      intervals.push(now - last);
      last = now;
      levels.add(latest.flight.levels);
      detail.add(latest.flight.detail);

      if (error || latest.flight.errors) throw Error("invalid flight");
    } while (last - start < 12000);
    measuring = false;
    flight.update({
      ...route({ elapsed_seconds: 1.4, entry_state }),
      altitude_world: 0.22,
    });
    await frame();
    capture(canvas, "turn");
    scene.set_haze(0);
    await frame();
    capture(canvas, "turnclear");
    scene.set_haze(haze);
    flight.update(entry_state);
    await wait(
      () =>
        latest.flight.levels.includes("5") &&
        scene.height_at(-0.65, 0) !== null,
    );
    const beneath = scene.height_at(-0.65, 0);
    configure("auto", "topside");
    await frame();
    const topside = scene.height_at(-0.65, 0);
    const measured = [...levels];
    if (
      !measured.some((s) => s.includes("5")) ||
      !measured.some((s) => !s.includes("5"))
    )
      throw Error("Route missed the detail transition");
    if (
      !Number.isFinite(beneath) ||
      !Number.isFinite(topside) ||
      Math.abs(beneath + topside - (1 + 2 * Math.tan((-8 * Math.PI) / 180))) >
        1e-5
    )
      throw Error("Relief mismatch");
    intervals.sort((a, b) => a - b);
    return {
      width: canvas.width,
      height: canvas.height,
      first,
      fps: (1000 * intervals.length) / (last - start),
      p95: intervals[Math.floor(0.95 * intervals.length)],
      p99: intervals[Math.floor(0.99 * intervals.length)],
      max: intervals.at(-1),
      over100: intervals.filter((x) => x > 100).length,
      frames: intervals.length,
      detail: [...detail],
      changes: latest.flight.changes,
      maxTriangles: peak,
      tiers,
      levels: [...levels],
      beneath,
      topside,
      loaded: latest.flight.loaded,
    };
  } finally {
    scene.destroy();
  }
}
