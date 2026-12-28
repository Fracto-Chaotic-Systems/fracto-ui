import { decode_render_mesh } from "../assets/WindowMeshReader.js";

// The worker may finish a strip in one burst. Keep the display clock independent
// of claims and uploads. Under sustained load shorten the dwell to keep about
// twelve seconds of inspection queued, preserving order across block boundaries.
export default class MeshPreviewQueue {
  pending = [];
  epoch = 0;
  busy = false;

  constructor(present, decode = decode_render_mesh) {
    this.present = present;
    this.decode = decode;
  }

  push(metadata, { geometry, compressed }) {
    // A tab can be throttled while hidden. Keep long tails as the original
    // compressed results rather than retaining a full GPU-sized mesh per tile.
    this.pending.push(
      this.pending.length < 8
        ? { metadata, geometry }
        : { metadata, compressed },
    );
    if (!this.busy) this.next();
  }

  reset() {
    clearTimeout(this.timer);
    this.epoch++;
    this.busy = false;
    this.pending.length = 0;
  }

  async next() {
    const item = this.pending.shift();
    this.busy = Boolean(item);
    if (!item) return;
    const epoch = this.epoch;
    const { metadata } = item;
    try {
      const geometry =
        item.geometry ?? (await this.decode(item.compressed, metadata.profile));
      if (epoch !== this.epoch) return;
      this.present({ tile: metadata, metadata, geometry }, () => {
        if (epoch !== this.epoch) return;
        // Start the dwell after React has committed the two canvases.
        const delay = Math.max(150, 12000 / Math.max(6, this.pending.length));
        this.timer = setTimeout(() => this.next(), delay);
      });
    } catch {
      // One failed preview must never stop the browser worker or its uploads.
      if (epoch === this.epoch) this.timer = setTimeout(() => this.next(), 0);
    }
  }
}
