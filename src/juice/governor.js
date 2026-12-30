// Watches frame times and asks for lower quality if we keep missing 60 fps.
// It only steps down, so the picture never flickers between two levels.
export class QualityGovernor {
  constructor({ slowFrameMs, levels, window = 90 }) {
    this.slow = slowFrameMs;
    this.max = levels - 1;
    this.window = window;
    this.reset();
  }

  reset() { this.level = 0; this.clear(); }
  clear() { this.sum = 0; this.count = 0; }

  // Returns true when the level just changed.
  sample(ms) {
    if (ms > 250) { this.clear(); return false; } // tab was hidden
    this.sum += ms;
    if (++this.count < this.window) return false;
    const average = this.sum / this.count;
    this.clear();
    if (average <= this.slow || this.level >= this.max) return false;
    this.level++;
    return true;
  }
}
