import { BODY } from './config.ts';

/** Solid block: centre in x and z, `y` is its underside. */
export interface Box { x: number; y: number; z: number; w: number; h: number; d: number }
export interface Vec { x: number; y: number; z: number }

/** Yaw 0 looks towards -Z and grows to the left, like a three.js camera. */
export function direction(yaw: number, pitch: number): Vec {
  const c = Math.cos(pitch);
  return { x: -Math.sin(yaw) * c, y: Math.sin(pitch), z: -Math.cos(yaw) * c };
}
export const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Distance along a unit ray to a box, or Infinity. */
export function rayBox(o: Vec, d: Vec, b: Box): number {
  let near = 0; let far = Infinity;
  for (const [p, v, lo, hi] of [[o.x, d.x, b.x - b.w / 2, b.x + b.w / 2], [o.y, d.y, b.y, b.y + b.h], [o.z, d.z, b.z - b.d / 2, b.z + b.d / 2]] as const) {
    if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) return Infinity; continue; }
    const a = (lo - p) / v; const c = (hi - p) / v;
    near = Math.max(near, Math.min(a, c)); far = Math.min(far, Math.max(a, c));
    if (near > far) return Infinity;
  }
  return near;
}
/** Distance to the first solid thing, the floor included. */
export function rayWorld(o: Vec, d: Vec, boxes: readonly Box[], max: number): number {
  let best = d.y < -1e-6 ? Math.min(max, o.y / -d.y) : max;
  for (const b of boxes) { const t = rayBox(o, d, b); if (t < best) best = t; }
  return best;
}
export function raySphere(o: Vec, d: Vec, c: Vec, r: number): number {
  const x = o.x - c.x; const y = o.y - c.y; const z = o.z - c.z;
  const b = x * d.x + y * d.y + z * d.z; const q = b * b - (x * x + y * y + z * z - r * r);
  if (q < 0) return Infinity;
  const t = -b - Math.sqrt(q);
  return t >= 0 ? t : -b + Math.sqrt(q) >= 0 ? 0 : Infinity;
}
/** Upright cylinder from `y` to `y + h`. */
export function rayCylinder(o: Vec, d: Vec, base: Vec, r: number, h: number): number {
  const x = o.x - base.x; const z = o.z - base.z;
  const a = d.x * d.x + d.z * d.z; const b = x * d.x + z * d.z; const c = x * x + z * z - r * r;
  let near = 0; let far = Infinity;
  if (a < 1e-9) { if (c > 0) return Infinity; } else {
    const q = b * b - a * c; if (q < 0) return Infinity;
    const s = Math.sqrt(q); near = Math.max(0, (-b - s) / a); far = (-b + s) / a;
  }
  if (Math.abs(d.y) < 1e-9) { if (o.y < base.y || o.y > base.y + h) return Infinity; } else {
    const p = (base.y - o.y) / d.y; const q = (base.y + h - o.y) / d.y;
    near = Math.max(near, Math.min(p, q)); far = Math.min(far, Math.max(p, q));
  }
  return near <= far ? near : Infinity;
}

export interface Target extends Vec { crouch: boolean }
export const heightOf = (t: { crouch: boolean }): number => (t.crouch ? BODY.crouch : BODY.stand);
export const eyeOf = (t: { crouch: boolean }): number => (t.crouch ? BODY.eyeCrouch : BODY.eyeStand);

/** Where a ray meets a fighter; the head is checked on its own. */
export function rayFighter(o: Vec, d: Vec, t: Target): { distance: number; head: boolean } | null {
  const h = heightOf(t);
  const head = raySphere(o, d, { x: t.x, y: t.y + h - BODY.headRadius, z: t.z }, BODY.headRadius);
  const body = rayCylinder(o, d, t, BODY.torsoRadius, h - BODY.headRadius * 2);
  if (head === Infinity && body === Infinity) return null;
  return head <= body ? { distance: head, head: true } : { distance: body, head: false };
}
