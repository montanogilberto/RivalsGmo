import { BODY, DT, MOVE } from './config.ts';
import { direction, eyeOf, wrapAngle, type Box, type Vec } from './geometry.ts';
import { weaponIn, type Weapon } from './weapons.ts';

/** One tick of player intent. Never says where the player is or what was hit: the server works that out. */
export interface PlayerInput {
  seq: number; forward: number; side: number; yaw: number; pitch: number;
  jump: boolean; crouch: boolean; sprint: boolean; fire: boolean; aim: boolean; reload: boolean;
  /** Slot to change to, or -1. */
  slot: number;
  /** Server tick this player was looking at, for lag compensation. */
  seen: number;
}
export type InputWire = [seq: number, forward: number, side: number, bits: number, yaw: number, pitch: number, slot: number, seen: number];
const MAX_PITCH = 1.54;
const round = (v: number, k: number) => Math.round(v * k) / k;

export function encodeInput(i: PlayerInput): InputWire {
  return [i.seq, Math.round(i.forward * 100), Math.round(i.side * 100),
    (i.jump ? 1 : 0) | (i.crouch ? 2 : 0) | (i.sprint ? 4 : 0) | (i.fire ? 8 : 0) | (i.aim ? 16 : 0) | (i.reload ? 32 : 0),
    round(i.yaw, 1e4), round(i.pitch, 1e4), i.slot, round(i.seen, 100)];
}
/** Validates untrusted data. Both ends decode, so prediction uses exactly the values the server will. */
export function decodeInput(raw: unknown): PlayerInput | null {
  if (!Array.isArray(raw) || raw.length !== 8 || !raw.every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
  const [seq, f, s, bits, yaw, pitch, slot, seen] = raw as InputWire;
  if (!Number.isSafeInteger(seq) || seq <= 0) return null;
  let forward = f / 100; let side = s / 100;
  const len = Math.hypot(forward, side);
  if (len > 1) { forward /= len; side /= len; }
  return {
    seq, forward, side, yaw: wrapAngle(yaw), pitch: Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch)),
    jump: (bits & 1) !== 0, crouch: (bits & 2) !== 0, sprint: (bits & 4) !== 0, fire: (bits & 8) !== 0, aim: (bits & 16) !== 0, reload: (bits & 32) !== 0,
    slot: slot === 0 || slot === 1 || slot === 2 || slot === 3 ? slot : -1, seen,
  };
}
export const IDLE: Omit<PlayerInput, 'seq' | 'yaw' | 'pitch' | 'seen'> = { forward: 0, side: 0, jump: false, crouch: false, sprint: false, fire: false, aim: false, reload: false, slot: -1 };

/** Everything one tick reads and writes. The synchronized player and the client's prediction both fit. */
export interface Body extends Vec {
  vx: number; vy: number; vz: number; yaw: number; pitch: number;
  crouch: boolean; grounded: boolean; aiming: boolean;
  slide: number; slideWait: number;
  primary: string; secondary: string; slot: number;
  ammo0: number; ammo1: number; spare0: number; spare1: number; throws: number;
  /** Ticks left until the next shot, and of the reload under way. */
  cooldown: number; reload: number;
  trigger: boolean;
  /** Shots so far; seeds the spread, so both ends scatter the pellets alike. */
  shots: number;
}
export const BODY_KEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'pitch', 'crouch', 'grounded', 'aiming', 'slide', 'slideWait', 'primary', 'secondary', 'slot', 'ammo0', 'ammo1', 'spare0', 'spare1', 'throws', 'cooldown', 'reload', 'trigger', 'shots'] as const satisfies readonly (keyof Body)[];
export function copyBody(to: Body, from: Body): void { for (const k of BODY_KEYS) (to as unknown as Record<string, unknown>)[k] = from[k]; }
export const newBody = (): Body => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, crouch: false, grounded: true, aiming: false, slide: 0, slideWait: 0, primary: 'cenzontle', secondary: 'colibri', slot: 0, ammo0: 0, ammo1: 0, spare0: 0, spare1: 0, throws: 0, cooldown: 0, reload: 0, trigger: false, shots: 0 });

/** Full magazines, standing still, primary in hand. */
export function equip(b: Body): void {
  const [p, s] = [weaponIn(b, 0), weaponIn(b, 1)];
  Object.assign(b, { slot: 0, ammo0: p.magazine, spare0: p.reserve, ammo1: s.magazine, spare1: s.reserve, throws: 1, cooldown: 0, reload: 0, trigger: false, vx: 0, vy: 0, vz: 0, slide: 0, slideWait: 0, crouch: false, grounded: true, aiming: false });
}

const EPS = 1e-4;
function touches(b: Box, x: number, y: number, z: number, height: number): boolean {
  return Math.abs(x - b.x) < b.w / 2 + BODY.radius - EPS && Math.abs(z - b.z) < b.d / 2 + BODY.radius - EPS && y < b.y + b.h - EPS && y + height > b.y + EPS;
}
export const fits = (x: number, y: number, z: number, height: number, boxes: readonly Box[]): boolean => !boxes.some((b) => touches(b, x, y, z, height));

function slideAlong(m: Body, axis: 'x' | 'z', delta: number, height: number, boxes: readonly Box[]): void {
  m[axis] += delta;
  for (const b of boxes) {
    if (!touches(b, m.x, m.y, m.z, height)) continue;
    const top = b.y + b.h;
    // Low enough to step on, and there is room above.
    if (m.grounded && top - m.y <= BODY.step && fits(m.x, top, m.z, height, boxes)) { m.y = top; continue; }
    const half = (axis === 'x' ? b.w : b.d) / 2 + BODY.radius;
    m[axis] = b[axis] - Math.sign(delta || b[axis] - m[axis] || 1) * half;
    if (axis === 'x') m.vx = 0; else m.vz = 0;
  }
}

/** Fixed movement step. The server runs it as the authority; the client, to predict and to replay. */
export function stepMovement(m: Body, i: PlayerInput, boxes: readonly Box[]): void {
  m.yaw = i.yaw; m.pitch = i.pitch;
  const speedNow = Math.hypot(m.vx, m.vz);
  if (m.slideWait > 0) m.slideWait--;
  if (i.crouch && !m.crouch && m.grounded && m.slideWait === 0 && speedNow > MOVE.walk + 0.6) {
    m.slide = MOVE.slideTicks; m.slideWait = MOVE.slideTicks + MOVE.slideCooldown;
    m.vx *= MOVE.slideSpeed / speedNow; m.vz *= MOVE.slideSpeed / speedNow;
  }
  if (m.slide > 0) { m.slide--; if (!i.crouch || !m.grounded) m.slide = 0; }
  // Standing up needs headroom.
  m.crouch = i.crouch || (m.crouch && !fits(m.x, m.y, m.z, BODY.stand, boxes));
  const height = m.crouch ? BODY.crouch : BODY.stand;

  const sin = Math.sin(i.yaw); const cos = Math.cos(i.yaw);
  const wx = -sin * i.forward + cos * i.side; const wz = -cos * i.forward - sin * i.side;
  if (m.slide > 0) {
    const k = Math.max(0, 1 - MOVE.slideFriction * DT); m.vx *= k; m.vz *= k;
  } else {
    const sprint = i.sprint && i.forward > 0.5 && !m.aiming && !i.fire && m.reload === 0;
    const top = m.crouch ? MOVE.crouch : m.aiming ? MOVE.aim : sprint ? MOVE.sprint : MOVE.walk;
    if (m.grounded) { const k = Math.max(0, 1 - MOVE.friction * DT); m.vx *= k; m.vz *= k; }
    // Pushes only up to the top speed in the direction asked for: quick to turn, impossible to overspeed.
    const len = Math.hypot(wx, wz);
    if (len > 0.01) {
      const want = top * len; const along = (m.vx * wx + m.vz * wz) / len;
      const push = Math.min((m.grounded ? MOVE.accel + MOVE.friction * top : MOVE.airAccel) * DT, Math.max(0, want - along));
      m.vx += (wx / len) * push; m.vz += (wz / len) * push;
    }
  }
  if (i.jump && m.grounded && fits(m.x, m.y + 0.1, m.z, height, boxes)) { m.vy = MOVE.jump; m.grounded = false; m.slide = 0; }

  slideAlong(m, 'x', m.vx * DT, height, boxes);
  slideAlong(m, 'z', m.vz * DT, height, boxes);

  const wasGrounded = m.grounded;
  m.vy -= MOVE.gravity * DT;
  const from = m.y; m.y += m.vy * DT; m.grounded = false;
  if (m.vy <= 0) {
    // Glued to steps on the way down.
    const probe = wasGrounded ? BODY.step : 0;
    let floor = 0;
    for (const b of boxes) { const top = b.y + b.h; if (top > floor && top <= from + EPS && Math.abs(m.x - b.x) < b.w / 2 + BODY.radius - EPS && Math.abs(m.z - b.z) < b.d / 2 + BODY.radius - EPS) floor = top; }
    if (m.y - probe <= floor) { m.y = floor; m.vy = 0; m.grounded = true; }
  } else {
    for (const b of boxes) if (touches(b, m.x, m.y, m.z, height)) { m.y = b.y - height; m.vy = 0; }
  }
}

export type Action = { kind: 'shot'; weapon: Weapon; seed: number } | { kind: 'throw' } | { kind: 'empty' } | { kind: 'reload' } | null;

/** One tick of the gun in hand: cadence, magazines, reloads and changes, all counted in ticks. */
export function stepWeapon(m: Body, i: PlayerInput): Action {
  if (i.slot >= 0 && i.slot !== m.slot && !(i.slot === 3 && m.throws === 0)) {
    m.slot = i.slot; m.reload = 0; m.cooldown = weaponIn(m, m.slot).draw;
  }
  const w = weaponIn(m, m.slot);
  m.aiming = i.aim && m.slot < 2 && m.reload === 0 && m.slide === 0;
  if (m.cooldown > 0) m.cooldown--;
  const ammo = m.slot === 0 ? m.ammo0 : m.ammo1; const spare = m.slot === 0 ? m.spare0 : m.spare1;
  const load = (a: number, s: number) => { if (m.slot === 0) { m.ammo0 = a; m.spare0 = s; } else { m.ammo1 = a; m.spare1 = s; } };
  if (m.reload > 0) {
    if (--m.reload === 0) { const n = Math.min(w.magazine - ammo, spare); load(ammo + n, spare - n); }
    m.trigger = i.fire;
    return null;
  }
  const pulled = i.fire && (w.fire === 'auto' || !m.trigger);
  const fresh = i.fire && !m.trigger;
  // A pull during the last moments of the cadence counts once it ends, by not marking the trigger as used.
  if (!i.fire) m.trigger = false; else if (m.cooldown === 0) m.trigger = true;
  if (m.slot < 2 && spare > 0 && m.cooldown === 0 && ((i.reload && ammo < w.magazine) || ammo === 0)) { m.reload = w.reload; m.aiming = false; return { kind: 'reload' }; }
  if (!pulled || m.cooldown > 0) return null;
  if (m.slot < 2) {
    if (ammo === 0) return fresh ? { kind: 'empty' } : null;
    load(ammo - 1, spare);
  } else if (m.slot === 3) {
    if (m.throws === 0) return null;
    m.throws--; m.shots++; m.slot = 0; m.cooldown = w.cooldown;
    return { kind: 'throw' };
  }
  m.shots++; m.cooldown = w.cooldown;
  return { kind: 'shot', weapon: w, seed: m.shots };
}

const random = (seed: number, n: number) => { let h = Math.imul(seed + 1, 374761393) ^ Math.imul(n + 7, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Radians the shots may stray right now. The crosshair shows the same number. */
export function spreadOf(m: Body, w: Weapon): number {
  const pace = Math.min(1, Math.hypot(m.vx, m.vz) / MOVE.sprint) + (m.grounded ? 0 : 1);
  return (m.aiming ? w.aimSpread : w.spread) * (m.crouch && m.slide === 0 ? 0.7 : 1) + w.moveSpread * pace * (m.aiming ? 0.5 : 1);
}
/** Directions of every pellet of one shot. */
export function pelletsOf(m: Body, w: Weapon, seed: number): Vec[] {
  const spread = spreadOf(m, w);
  return Array.from({ length: w.pellets }, (_, n) => {
    const r = Math.sqrt(random(seed, n * 2)) * spread; const a = random(seed, n * 2 + 1) * Math.PI * 2;
    return direction(m.yaw + Math.cos(a) * r / Math.max(0.2, Math.cos(m.pitch)), m.pitch + Math.sin(a) * r);
  });
}
export const eyes = (m: Vec & { crouch: boolean }): Vec => ({ x: m.x, y: m.y + eyeOf(m), z: m.z });
