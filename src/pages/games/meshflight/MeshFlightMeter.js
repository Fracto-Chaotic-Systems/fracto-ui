/** Frame-rate counter reporting at a fixed interval; no allocation between reports. */
export function create_frame_meter({ report_ms = 500 } = {}) {
  let start = null,
    last = null,
    frames = 0,
    worst = 0,
    cpu = 0;
  return {
    /** Call once per drawn frame with its timestamp and CPU cost in ms. */
    frame(time, cpu_ms = 0) {
      if (last === null) {
        start = last = time;
        return null;
      }
      frames++;
      worst = Math.max(worst, time - last);
      cpu += cpu_ms;
      last = time;
      const elapsed = time - start;
      if (elapsed < report_ms) return null;
      const report = {
        frames_per_second: (frames * 1000) / elapsed,
        frame_ms: elapsed / frames,
        worst_frame_ms: worst,
        cpu_ms: cpu / frames,
      };
      start = time;
      frames = worst = cpu = 0;
      return report;
    },
    reset() {
      start = last = null;
      frames = worst = cpu = 0;
    },
  };
}
