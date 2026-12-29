import { decode_render_mesh } from "../assets/WindowMeshReader.js";

const WINDOW = 120000, // production is measured over this long
  STALE = 60000, // never show a tile much older than this
  LIMIT = 240; // tiles kept while the tab cannot draw

/** Spool between production and the eye. Tiles are built in quick bursts with
 * long waits for source pages between them. The spool measures the rate over
 * whole cycles, waits included, and deals the tiles out evenly at that rate, so
 * a burst lasts until the next one. No tile stays for less than `minimum` ms;
 * when production is faster than that, tiles are left out at even distances and
 * the display keeps up instead of falling behind. Times this tab's completed
 * builds, not batched upload acknowledgements.
 */
export default class MeshPreviewQueue {
  pending = [];
  arrivals = [];
  minimum = 1000;
  expected = 2000;
  share = 0;
  epoch = 0;
  busy = false;

  constructor(present, decode = decode_render_mesh, frame = (draw) => requestAnimationFrame(draw)) {
    this.present = present;
    this.decode = decode;
    this.frame = frame;
  }

  /** The rate to assume until this tab has measured its own. */
  expect(interval) {
    if (interval > 0 && Number.isFinite(interval))
      this.expected = Math.min(10000, interval);
  }

  push(metadata, { geometry, compressed }) {
    const at = performance.now();
    this.arrivals.push(at);
    while (at - this.arrivals[0] > WINDOW || this.arrivals.length > 2400)
      this.arrivals.shift();
    // Keep long tails as the original compressed results rather than
    // retaining a full GPU-sized mesh per tile.
    this.pending.push(
      this.pending.length < 8
        ? { at, metadata, geometry }
        : { at, metadata, compressed },
    );
    // A hidden tab does not draw. Thin out evenly what it could not show.
    if (this.pending.length > LIMIT)
      this.pending = this.pending.filter((_, i) => i % 2);
    if (!this.busy) this.schedule();
  }

  /** Average time per built tile and the number of tiles in a burst. */
  production() {
    const { arrivals } = this,
      count = arrivals.length;
    const gaps = arrivals.slice(1).map((at, i) => at - arrivals[i]);
    const usual = gaps.toSorted((a, b) => a - b)[gaps.length >> 1] ?? 0;
    const starts = gaps.flatMap((gap, i) =>
      gap > 1500 && gap > 4 * usual ? [i + 1] : [],
    );
    if (starts.length) {
      // Count whole cycles only: a burst in progress would look too fast.
      const last = starts.at(-1);
      const interval = (arrivals[last] - arrivals[0]) / last;
      // A wait longer than usual slows the display before it runs dry.
      const waiting = (performance.now() - arrivals[0]) / count;
      return {
        interval: Math.min(2 * interval, Math.max(interval, waiting)),
        burst: last / starts.length,
      };
    }
    const span = arrivals.at(-1) - arrivals[0];
    if (count >= 5 && span >= 5000)
      return { interval: span / (count - 1), burst: 1 };
    // Nothing measured yet: what waits may be one burst.
    return { interval: this.expected, burst: this.pending.length };
  }

  /** How long the next tile stays, and how many tiles that time stands for. */
  pace() {
    const { interval, burst } = this.production();
    const waiting = this.pending.length;
    // Hold a small reserve against late pages; work off what exceeds a burst.
    const usual = burst + 4;
    const wanted =
      waiting > usual
        ? interval * Math.max(0.5, usual / waiting)
        : waiting < 2 && burst > 1
          ? 1.3 * interval
          : interval;
    return {
      dwell: Math.max(this.minimum, wanted),
      tiles: Math.max(1, this.minimum / wanted),
    };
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
    this.share = 0;
  }

  async next() {
    const started = performance.now();
    const { dwell, tiles } = this.pace();
    // Leave out the tiles that this one stands for.
    this.share += tiles - 1;
    while (this.share >= 1 && this.pending.length > 1) {
      this.pending.shift();
      this.share--;
    }
    this.share = Math.min(1, this.share);
    while (this.pending.length > 1 && started - this.pending[0].at > STALE)
      this.pending.shift();
    const item = this.pending.shift();
    this.busy = Boolean(item);
    if (!item) return;
    const epoch = this.epoch;
    const { metadata } = item;
    try {
      const geometry =
        item.geometry ?? (await this.decode(item.compressed, metadata.profile));
      if (epoch !== this.epoch) return;
      const spool = { dwell, tiles, behind: started - item.at };
      this.present({ tile: metadata, metadata, geometry, spool }, () => {
        if (epoch !== this.epoch) return;
        // Count decoding and drawing toward the time of this pair, and always
        // allow a paint between committed pairs.
        const delay = Math.max(0, dwell - (performance.now() - started));
        this.timer = setTimeout(() => this.schedule(), delay);
      });
    } catch {
      // One failed preview must never stop the browser worker or its uploads.
      if (epoch === this.epoch) this.schedule();
    }
  }
}
