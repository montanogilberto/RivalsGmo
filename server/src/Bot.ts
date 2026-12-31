import { IDLE, MOVE, TICK_RATE, eyeOf, eyes, rayWorld, ticks, weaponIn, wrapAngle, type ArenaMap, type BotLevel, type Fighter, type KitSpot, type PlayerInput } from '@asalto/shared';
import type { Nav } from './Nav.ts';

/** What separates an easy bot from a hard one. None of them sees through walls or shoots faster than its weapon. */
const SKILL: Readonly<Record<BotLevel, { react: number; turn: number; error: number; headshots: number; throws: number }>> = {
  facil: { react: ticks(0.7), turn: 3.2, error: 0.085, headshots: 0, throws: 0.001 },
  normal: { react: ticks(0.6), turn: 5.5, error: 0.065, headshots: 0.15, throws: 0.003 },
  dificil: { react: ticks(0.24), turn: 9, error: 0.022, headshots: 0.35, throws: 0.006 },
};

/** With this much health or less, a bot that sees nobody goes for a kit. */
const HURT = 55;

/** Plays by producing the same inputs a person would send. */
export class Bot {
  private path: { x: number; z: number }[] = [];
  private think = 0; private seenFor = 0; private strafe = 1; private strafeFor = 0; private stuck = 0;
  private wobble = Math.random() * 100; private high = false; private lastX = 0; private lastZ = 0; private trigger = false;
  private readonly skill: (typeof SKILL)[BotLevel];
  constructor(level: BotLevel) { this.skill = SKILL[level]; }
  reset(): void { this.path = []; this.think = Math.floor(Math.random() * 15); this.seenFor = 0; }

  input(me: Fighter, foes: readonly Fighter[], map: ArenaMap, nav: Nav, tick: number, kits: readonly KitSpot[] = []): PlayerInput {
    const out: PlayerInput = { ...IDLE, seq: me.seq + 1, yaw: me.yaw, pitch: me.pitch, seen: tick };
    const eye = eyes(me);
    let target: Fighter | null = null; let near = Infinity; let closest: Fighter | null = null; let any = Infinity;
    for (const f of foes) {
      const to = { x: f.x - eye.x, y: f.y + eyeOf(f) - 0.25 - eye.y, z: f.z - eye.z }; const d = Math.hypot(to.x, to.y, to.z) || 0.01;
      if (d < any) { any = d; closest = f; }
      // Behind its back only when very close: it hears you.
      const facing = Math.abs(wrapAngle(Math.atan2(-to.x, -to.z) - me.yaw)) < 1.25 || d < 5;
      if (d < near && facing && rayWorld(eye, { x: to.x / d, y: to.y / d, z: to.z / d }, map.blocks, d) >= d - 0.05) { near = d; target = f; }
    }
    const turn = (yaw: number, pitch: number, rate: number) => {
      const k = rate / TICK_RATE; const dy = wrapAngle(yaw - me.yaw);
      out.yaw = wrapAngle(me.yaw + Math.max(-k, Math.min(k, dy * 0.45))); out.pitch = me.pitch + Math.max(-k, Math.min(k, (pitch - me.pitch) * 0.45));
      return Math.abs(wrapAngle(yaw - out.yaw)) + Math.abs(pitch - out.pitch);
    };
    const go = (x: number, z: number) => {
      const a = Math.atan2(-(x - me.x), -(z - me.z)) - out.yaw; out.forward = Math.cos(a); out.side = -Math.sin(a);
    };

    if (target) {
      if (this.seenFor++ === 0) this.high = Math.random() < this.skill.headshots;
      const w = weaponIn(me, me.slot);
      const best = weaponIn(me, 0).id === 'mapache' ? 7 : weaponIn(me, 0).id === 'tecolote' ? 24 : 15;
      const drift = this.skill.error * (1 + 1.5 * Math.exp(-this.seenFor / 25)); this.wobble += 0.09;
      const height = target.y + eyeOf(target) - (this.high ? 0.05 : 0.45) - eye.y; const flat = Math.hypot(target.x - eye.x, target.z - eye.z);
      const off = turn(Math.atan2(-(target.x - eye.x), -(target.z - eye.z)) + Math.sin(this.wobble * 1.7) * drift, Math.atan2(height, flat) + Math.cos(this.wobble * 1.1) * drift * 0.6, this.skill.turn);
      if (this.seenFor > this.skill.react && off < 0.05 + 0.35 / near) {
        this.trigger = w.fire === 'auto' ? (tick + me.shots) % 40 < 28 : !this.trigger;
        out.fire = this.trigger;
      }
      out.aim = near > 14 && me.slot < 2;
      if (near < 2 && me.slot !== 2) out.slot = 2;
      // The secondary spares a reload in the open, but only while it has rounds: an empty one goes back to the primary, which reloads.
      else if (me.slot === 0 && me.ammo0 === 0 && me.ammo1 + me.spare1 > 0) out.slot = 1;
      else if (me.slot === 1 && me.ammo1 + me.spare1 === 0 && me.ammo0 + me.spare0 > 0) out.slot = 0;
      else if (me.slot >= 2 && near > 3) out.slot = 0;
      else if (me.throws > 0 && near > 7 && near < 18 && Math.random() < this.skill.throws) { out.slot = 3; }
      if (me.slot === 3) { out.fire = !me.trigger; out.slot = -1; }
      if (--this.strafeFor <= 0) { this.strafe = Math.random() < 0.2 ? 0 : -this.strafe || 1; this.strafeFor = ticks(0.35 + Math.random() * 0.8); }
      out.side = this.strafe; out.forward = near > best + 3 ? 0.8 : near < best - 5 ? -0.6 : 0;
      out.crouch = this.skill.react < ticks(0.5) && near > 16 && this.strafe === 0;
      this.path = [];
    } else {
      this.seenFor = 0;
      const next = this.path[0];
      if (next && Math.hypot(next.x - me.x, next.z - me.z) < 0.5) this.path.shift();
      if (--this.think <= 0 || this.path.length === 0) {
        this.think = ticks(1.2 + Math.random());
        const far = (k: KitSpot) => Math.hypot(k.x - me.x, k.z - me.z);
        const kit = me.hp <= HURT ? [...kits].sort((a, b) => far(a) - far(b))[0] : undefined;
        const goal = kit ?? (closest && Math.random() < 0.8 ? { x: closest.x + (Math.random() - 0.5) * 8, z: closest.z + (Math.random() - 0.5) * 8 } : nav.randomSpot());
        this.path = nav.path(me, goal);
      }
      const to = this.path[0];
      if (to) { turn(Math.atan2(-(to.x - me.x), -(to.z - me.z)), 0, 5); go(to.x, to.z); out.sprint = Math.hypot(to.x - me.x, to.z - me.z) > 5; }
      if (me.slot !== 0 && me.ammo0 + me.spare0 > 0) out.slot = 0;
      const w = weaponIn(me, me.slot); out.reload = me.slot === 0 && me.ammo0 < w.magazine * 0.6;
    }
    this.stuck = Math.hypot(me.x - this.lastX, me.z - this.lastZ) < MOVE.crouch / TICK_RATE / 3 && Math.hypot(out.forward, out.side) > 0.5 ? this.stuck + 1 : 0;
    this.lastX = me.x; this.lastZ = me.z;
    if (this.stuck > 12) { out.jump = true; this.path = []; this.strafe = -this.strafe; this.stuck = 0; }
    return out;
  }
}
