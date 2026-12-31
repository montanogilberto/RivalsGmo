/** Steps of resolution, as a part of what the quality setting asks for. */
const STEPS = [1, 0.85, 0.7, 0.55] as const;
/** Frames looked at before deciding, or fewer once they add up to `LONGEST` ms: the slower the device, the sooner it needs help. */
const WINDOW = 90;
const LONGEST = 1500;

/**
 * Keeps the game fluid on whatever device it runs: draws fewer pixels while frames take too long. Nothing else changes, least of all the rules.
 * Slow to act and slower to go back, because each change costs a hitch of its own and seesawing would be worse than either.
 */
export class AdaptiveResolution {
  private step = 0;
  private readonly times = new Float32Array(WINDOW);
  private n = 0;
  private elapsed = 0;
  private calm = 0;
  /** Windows to wait before trying a higher step; doubles each time that turns out to be too much. */
  private patience = 6;
  private raised = false;
  /** Length of a frame at full resolution, to know whether drawing less helps. */
  private full = Infinity;
  private helps = false;
  /** Windows left before trying again, after fewer pixels did not help: something else set the pace, like a phone that saves battery at 30 frames per second. */
  private rest = 0;
  private nextRest = 40;

  /** Call once per frame with its length in milliseconds. Returns the new scale when it changes. */
  frame(ms: number): number | null {
    if (ms > 250) { this.n = this.elapsed = 0; return null; } // the tab was hidden, or the page was busy with something else
    this.times[this.n++] = ms;
    this.elapsed += ms;
    if (this.n < WINDOW && this.elapsed < LONGEST) return null;
    const typical = [...this.times.subarray(0, this.n)].sort((a, b) => a - b)[Math.floor(this.n * 0.6)]!;
    this.n = this.elapsed = 0;
    if (typical > 21) {
      this.calm = 0;
      if (this.rest > 0) { this.rest--; return null; }
      if (this.raised) { this.patience = Math.min(60, this.patience * 2); this.raised = false; }
      if (this.step === 0) { this.full = typical; this.helps = false; }
      // Judged with half the pixels: a gain that large does not get lost among the ups and downs of a busy device.
      if (this.step === 2 && !this.helps) {
        if (typical > this.full * 0.85) { this.step = 0; this.rest = this.nextRest; this.nextRest *= 2; return STEPS[0]; }
        this.helps = true;
      }
      if (this.step < STEPS.length - 1) return STEPS[++this.step]!;
    } else if (typical < 17.5) {
      if (this.step > 0 && ++this.calm >= this.patience) { this.calm = 0; this.raised = true; return STEPS[--this.step]!; }
    } else this.calm = 0;
    return null;
  }
  get scale(): number { return STEPS[this.step]!; }
}
