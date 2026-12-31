import { TICK_RATE, wrapAngle } from '@asalto/shared';

const TICK_MS = 1000 / TICK_RATE;
/** Estimates the server tick right now, smoothing out how irregularly packets arrive. From Super GMO. */
export class ServerClock {
  private offset: number | null = null;
  observe(tick: number, now: number): void {
    const sample = tick * TICK_MS - now;
    if (this.offset === null || Math.abs(sample - this.offset) > 1000) this.offset = sample;
    // The fastest packets are the most truthful: jump forward to them, drift back slowly.
    else this.offset += (sample - this.offset) * (sample > this.offset ? 0.25 : 0.02);
  }
  tickAt(now: number): number { return this.offset === null ? 0 : (now + this.offset) / TICK_MS; }
}
export interface Pose { x: number; y: number; z: number; yaw: number; pitch: number; crouch: boolean; grounded: boolean; slide: boolean }
/** One remote fighter over the last instants, sampled slightly in the past. */
export class Track {
  private readonly points: (Pose & { tick: number })[] = [];
  push(tick: number, p: Pose): void {
    const last = this.points.at(-1); if (last && tick <= last.tick) return;
    if (last && Math.hypot(p.x - last.x, p.z - last.z) > 3) this.points.length = 0; // a new round, not a fast slide
    this.points.push({ ...p, tick }); if (this.points.length > 30) this.points.shift();
  }
  sample(tick: number): Pose | null {
    const pts = this.points; if (!pts.length) return null;
    for (let i = pts.length - 1; i > 0; i--) {
      const a = pts[i - 1]!; const b = pts[i]!; if (tick < a.tick) continue;
      const k = Math.min(1, (tick - a.tick) / (b.tick - a.tick)); const mix = (p: number, q: number) => p + (q - p) * k;
      return { x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), yaw: a.yaw + wrapAngle(b.yaw - a.yaw) * k, pitch: mix(a.pitch, b.pitch), crouch: b.crouch, grounded: b.grounded, slide: b.slide };
    }
    return pts[0]!;
  }
}
