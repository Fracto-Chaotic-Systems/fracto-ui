import { decode_render_mesh } from "../assets/WindowMeshReader.js";

// Time this tab's completed builds, not batched upload acknowledgements.
// Use a short initial interval only until there's a measurable arrival rate.
export default class MeshPreviewQueue {
  pending = [];
  arrivals = [];
  interval = 600;
  epoch = 0;
  busy = false;

  constructor(present, decode = decode_render_mesh, frame = (draw) => requestAnimationFrame(draw)) {
    this.present = present;
    this.decode = decode;
    this.frame = frame;
  }

  push(metadata, { geometry, compressed }) {
    const now = performance.now();
    const samples = this.arrivals;
    if (now - samples.at(-1) > 10000) {
      samples.length = 0;
      this.interval = 600;
    }
    samples.push(now);
    if (samples.length > 17) samples.shift();
    const span = now - samples[0];
    if (span >= 1000 || (samples.length === 17 && span > 0))
      this.interval = span / (samples.length - 1);
    // A tab can be throttled while hidden. Keep long tails as the original
    // compressed results rather than retaining a full GPU-sized mesh per tile.
    this.pending.push(
      this.pending.length < 8
        ? { metadata, geometry }
        : { metadata, compressed },
    );
    if (!this.busy) this.schedule();
  }

  schedule() {
    this.busy = this.pending.length > 0;
    if (!this.busy) return;
    const epoch = this.epoch;
    this.frame(() => {
      if (epoch === this.epoch) this.next();
    });
  }

  reset() {
    clearTimeout(this.timer);
    this.epoch++;
    this.busy = false;
    this.pending.length = 0;
    this.arrivals.length = 0;
    this.interval = 600;
  }

  async next() {
    const item = this.pending.shift();
    this.busy = Boolean(item);
    if (!item) return;
    const epoch = this.epoch;
    const started = performance.now();
    const { metadata } = item;
    try {
      const geometry =
        item.geometry ?? (await this.decode(item.compressed, metadata.profile));
      if (epoch !== this.epoch) return;
      this.present({ tile: metadata, metadata, geometry }, () => {
        if (epoch !== this.epoch) return;
        // Count decoding and drawing toward the interval. Drain excess backlog
        // progressively, always allowing a paint between committed pairs.
        const period = this.interval / (1 + Math.max(0, this.pending.length - 1) / 16);
        const delay = Math.max(0, period - (performance.now() - started));
        this.timer = setTimeout(() => this.schedule(), delay);
      });
    } catch {
      // One failed preview must never stop the browser worker or its uploads.
      if (epoch === this.epoch) this.schedule();
    }
  }
}
