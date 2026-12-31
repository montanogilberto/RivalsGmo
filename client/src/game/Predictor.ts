import { copyBody, newBody, stepMovement, stepWeapon, type Action, type Body, type Box, type PlayerInput } from '@asalto/shared';

/** Bigger corrections (a new round) snap instead of sliding. */
const SNAP = 2.5;

/**
 * Prediction with reconciliation, as in Super GMO: moves the player at once and, for every server state,
 * starts again from the authoritative body and replays the inputs it has not seen yet. Here the gun is predicted too.
 */
export class Predictor {
  readonly now: Body = newBody();
  private readonly prev = { x: 0, y: 0, z: 0 };
  private readonly error = { x: 0, y: 0, z: 0 };
  private pending: PlayerInput[] = [];
  private seq = 0;
  boxes: readonly Box[] = [];
  nextSeq(): number { return ++this.seq; }

  apply(i: PlayerInput, moving: boolean): Action {
    const { prev, now } = this; prev.x = now.x; prev.y = now.y; prev.z = now.z;
    this.pending.push(i); if (this.pending.length > 90) this.pending.shift();
    return this.step(i, moving);
  }
  private step(i: PlayerInput, moving: boolean): Action {
    if (!moving) { this.now.yaw = i.yaw; this.now.pitch = i.pitch; return null; }
    stepMovement(this.now, i, this.boxes); return stepWeapon(this.now, i);
  }
  reconcile(server: Body, seq: number, moving: boolean): void {
    this.seq = Math.max(this.seq, seq);
    this.pending = this.pending.filter((i) => i.seq > seq);
    const { now, prev, error } = this; const { x, y, z } = now;
    copyBody(now, server);
    for (const i of this.pending) this.step(i, moving);
    const d = { x: x - now.x, y: y - now.y, z: z - now.z };
    prev.x -= d.x; prev.y -= d.y; prev.z -= d.z;
    if (Math.hypot(d.x, d.y, d.z) > SNAP) { error.x = error.y = error.z = 0; prev.x = now.x; prev.y = now.y; prev.z = now.z; return; }
    error.x += d.x; error.y += d.y; error.z += d.z;
  }
  /** How far the last corrections still are from being absorbed. */
  get drift(): number { return Math.hypot(this.error.x, this.error.y, this.error.z); }
  /** Position to draw; `alpha` is the part of the current tick already gone. */
  sample(alpha: number, dt: number): { x: number; y: number; z: number } {
    const { now, prev, error } = this; const k = Math.exp(-14 * dt); error.x *= k; error.y *= k; error.z *= k;
    const mix = (a: 'x' | 'y' | 'z') => prev[a] + (now[a] - prev[a]) * alpha + error[a];
    return { x: mix('x'), y: mix('y'), z: mix('z') };
  }
}
