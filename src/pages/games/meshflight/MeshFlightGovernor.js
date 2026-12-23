// Use active drawing time, not CPU time. Sample half-second windows and
// require sustained pressure before sacrificing an entire level of detail.
export class FlightGovernor {
  tier = 2;
  changes = 0;
  recovery = 6;
  lastUpgrade = -Infinity;

  constructor() {
    this.resetTiming();
  }

  resetTiming() {
    this.last = null;
    this.elapsed = this.frames = this.slow = this.fast = 0;
  }

  frame(time) {
    const dt = time - this.last;
    if (this.last === null || dt <= 0 || dt >= 1000) {
      this.resetTiming();
      this.last = time;
      return false;
    }
    this.last = time;
    this.elapsed += dt;
    this.frames++;
    if (this.elapsed < 500) return false;
    const mean = this.elapsed / this.frames;
    this.elapsed = this.frames = 0;
    // Leave room for vsync jitter on 60 Hz displays.
    this.slow = mean > 18 ? this.slow + 1 : 0;
    this.fast = mean <= 17 ? this.fast + 1 : 0;
    if (this.slow >= 2 && this.tier > 0) {
      this.tier--;
      // Back off repeated unsuccessful attempts on refresh-limited displays.
      this.recovery =
        time - this.lastUpgrade < 5000 ? Math.min(48, this.recovery * 2) : 6;
      this.lastUpgrade = -Infinity;
    } else if (this.fast >= this.recovery && this.tier < 2) {
      this.tier++;
      this.lastUpgrade = time;
    } else return false;
    this.fast = this.slow = 0;
    this.changes++;
    return true;
  }
}

export function use_fine_grid(level, tier) {
  return tier === 2 || (tier === 1 && level === 5);
}
