import {
  BODY, DT, DuelState, Fighter, IDLE, KIT, KITS, LAG, MAPS, MATCH, MAX_HP, PINATA, Pinata, WEAPONS, damageAt, decodeInput, direction, equip, eyeOf, eyes, heightOf, loadoutOf, pelletsOf, rayFighter, rayWorld, stepMovement, stepWeapon,
  avatarOf, type ArenaMap, type AvatarId, type BotLevel, type Fx, type KitSpot, type Loadout, type MapId, type Phase, type PlayerInput, type Target, type Vec, type Weapon,
} from '@asalto/shared';
import { Bot } from './Bot.ts';
import { Nav } from './Nav.ts';

/** Each bot shows its own animal, or the closest relative there is a picture of. */
const BOTS: Readonly<Record<string, AvatarId>> = {
  Tlacuache: 'tlacuache', Axolote: 'ajolote', Cacomixtle: 'tejon', Quetzal: 'quetzal', Ocelote: 'jaguar', Tejón: 'tejon', Zopilote: 'zopilote', Ajolotín: 'ajolote', Coyote: 'coyote', Jaguarundi: 'jaguar', Chachalaca: 'quetzal', Correcaminos: 'quetzal',
};
const MAX_QUEUE = 12;
/** Without inputs for this long, the body goes on without its player: nobody hangs in the air by staying silent. */
const SILENT_TICKS = 8;

interface Seat { queue: PlayerInput[]; credit: number; silent: number; wish: Loadout; bot: Bot | null; past: (Target & { tick: number })[]; hurtBy: Map<string, number>;
  /** Someone just took this bot's place: it keeps playing until they move, so nobody dies while the arena loads. `look` is where they were facing. */
  handover?: { look: { yaw: number; pitch: number } | null } | undefined }
interface Flying { state: Pinata; v: Vec; fuse: number; by: string; team: number }

/** The rules of a match, without any network: phases, movement, shots and who won. */
export class Match {
  readonly state: DuelState;
  readonly level: BotLevel;
  map!: ArenaMap;
  private nav!: Nav;
  private readonly seats = new Map<string, Seat>();
  private flying = new Map<string, Flying>();
  private readonly emit: (fx: Fx) => void;
  private made = 0;
  /** Tick at which each kit that was taken comes back. */
  private readonly restock = new Map<number, number>();

  constructor(state: DuelState, map: MapId, level: BotLevel, emit: (fx: Fx) => void) { this.state = state; this.level = level; this.emit = emit; this.useMap(map); }

  private useMap(id: MapId): void { this.state.map = id; this.map = MAPS[id]; this.nav = new Nav(this.map); this.stock(); }
  private stock(): void { this.restock.clear(); this.state.kits = (1 << this.map.kits.length) - 1; }
  private hasKit(i: number): boolean { return (this.state.kits & (1 << i)) !== 0; }
  get phase(): Phase { return this.state.phase as Phase; }
  private get moving(): boolean { return this.phase === 'active' || this.phase === 'roundEnd'; }
  list(): [string, Fighter][] { return [...this.state.fighters.entries()] as [string, Fighter][]; }
  get humans(): number { return this.list().filter(([, f]) => !f.bot).length; }
  get full(): boolean { return this.state.fighters.size >= this.state.size * 2; }

  add(id: string, name: string, loadout: unknown, bot = false): Fighter {
    const count = [0, 0]; for (const [, f] of this.list()) count[f.team]!++;
    const f = new Fighter();
    f.name = name; f.bot = bot; f.team = count[1]! < count[0]! ? 1 : 0;
    this.seats.set(id, { queue: [], credit: 0, silent: 0, wish: loadoutOf(loadout), bot: bot ? new Bot(this.level) : null, past: [], hurtBy: new Map() });
    this.state.fighters.set(id, f);
    this.place(id, f);
    return f;
  }
  /** Someone arrives with the match under way: they take the place of a bot, on the side with fewer people. False when there is none. */
  replaceBot(id: string, name: string, loadout: unknown): Fighter | null {
    const bots = this.list().filter(([, f]) => f.bot); if (!bots.length) return null;
    const people = [0, 0]; for (const [, f] of this.list()) if (!f.bot) people[f.team]!++;
    const score = [this.state.score0, this.state.score1];
    const [old, was] = bots.sort(([, a], [, b]) => people[a.team]! - people[b.team]! || score[a.team]! - score[b.team]! || a.team - b.team || Number(b.alive) - Number(a.alive))[0]!;
    const f = was.clone() as Fighter; const seat = this.seats.get(old)!;
    Object.assign(f, { name, bot: false, host: false, connected: true, ready: false, seq: 0, kills: 0, deaths: 0, assists: 0, damage: 0 });
    Object.assign(seat, { queue: [], credit: 0, silent: 0, wish: loadoutOf(loadout), handover: { look: null } });
    this.state.fighters.delete(old); this.seats.delete(old); this.state.fighters.set(id, f); this.seats.set(id, seat);
    // Whatever the bot had in the air or had already hurt now belongs to its successor.
    for (const g of this.flying.values()) if (g.by === old) g.by = id;
    for (const { hurtBy } of this.seats.values()) { const n = hurtBy.get(old); if (n !== undefined) { hurtBy.delete(old); hurtBy.set(id, n); } }
    if (this.phase === 'loadout') { seat.bot = null; seat.handover = undefined; this.dress(id); }
    return f;
  }
  /** Leaves an empty place while waiting; during a match a bot takes over, so the teams stay even. */
  remove(id: string): void {
    const f = this.state.fighters.get(id); const seat = this.seats.get(id);
    if (!f || !seat) return;
    if (this.phase === 'waiting') { this.state.fighters.delete(id); this.seats.delete(id); return; }
    f.bot = true; f.connected = true; f.host = false; f.name = this.botName(); f.avatar = avatarOf(BOTS[f.name]); f.character = ''; f.ready = true;
    seat.queue = []; seat.bot = new Bot(this.level); seat.handover = undefined;
  }
  private botName(): string { const used = new Set(this.list().map(([, f]) => f.name)); return Object.keys(BOTS).filter((n) => !used.has(n)).sort(() => Math.random() - 0.5)[0] ?? 'Bot'; }
  fillWithBots(): void { const kits = [['cenzontle', 'colibri'], ['mapache', 'colibri'], ['cenzontle', 'abejorro'], ['tecolote', 'abejorro']]; while (!this.full) { const [primary, secondary] = kits[Math.floor(Math.random() * kits.length)]!; const name = this.botName(); this.add(`bot${++this.made}`, name, { primary, secondary }, true).avatar = avatarOf(BOTS[name]); } }

  wish(id: string, raw: unknown): void {
    const seat = this.seats.get(id); if (!seat) return;
    seat.wish = loadoutOf(raw);
    if (this.phase === 'waiting' || this.phase === 'loadout') this.dress(id);
  }
  private dress(id: string): void { const f = this.state.fighters.get(id)!; Object.assign(f, this.seats.get(id)!.wish); equip(f); }
  ready(id: string): void { const f = this.state.fighters.get(id); if (f && (this.phase === 'loadout' || this.phase === 'results')) f.ready = true; }
  push(id: string, raw: unknown): void {
    const seat = this.seats.get(id); const input = decodeInput(raw);
    if (!seat || !input || (seat.bot && !seat.handover)) return;
    const f = this.state.fighters.get(id)!; const last = seat.queue.at(-1)?.seq ?? f.seq;
    if (input.seq <= last || input.seq > last + 600) return;
    if (seat.handover) {
      const look = seat.handover.look ??= { yaw: input.yaw, pitch: input.pitch };
      const moved = input.forward || input.side || input.jump || input.crouch || input.fire || input.aim || input.reload || input.slot >= 0 || input.yaw !== look.yaw || input.pitch !== look.pitch;
      if (!moved) { f.seq = input.seq; return; }
      seat.bot = null; seat.handover = undefined;
    }
    seat.queue.push(input);
    if (seat.queue.length > MAX_QUEUE) seat.queue.shift();
  }

  begin(): void {
    if (this.phase !== 'waiting' && this.phase !== 'results') return;
    this.fillWithBots();
    Object.assign(this.state, { round: 0, score0: 0, score1: 0, winner: -1 });
    for (const [id, f] of this.list()) { Object.assign(f, { kills: 0, deaths: 0, assists: 0, damage: 0, ready: f.bot }); this.dress(id); this.place(id, f); }
    this.enter('loadout', MATCH.loadoutTicks);
  }
  /** After the results, back to waiting with the people only: the bots return when the next match begins. */
  regroup(): void {
    if (this.phase !== 'results') return;
    for (const [id, f] of this.list()) if (f.bot) { this.state.fighters.delete(id); this.seats.delete(id); }
    this.state.pinatas.clear(); this.flying.clear(); this.stock();
    Object.assign(this.state, { round: 0, score0: 0, score1: 0, winner: -1 });
    for (const [id, f] of this.list()) { Object.assign(f, { kills: 0, deaths: 0, assists: 0, damage: 0, ready: false }); this.dress(id); this.place(id, f); }
    this.enter('waiting', 0);
  }
  private enter(phase: Phase, ticks: number): void { this.state.phase = phase; this.state.until = ticks ? this.state.tick + ticks : 0; }

  private place(id: string, f: Fighter): void {
    const mates = this.list().filter(([, o]) => o.team === f.team).map(([k]) => k);
    const spots = this.map.spawns[f.team as 0 | 1]; const s = spots[Math.max(0, mates.indexOf(id)) % spots.length]!;
    Object.assign(f, { x: s.x, y: 0, z: s.z, yaw: s.yaw, pitch: 0, hp: MAX_HP, alive: true });
    equip(f);
    const seat = this.seats.get(id)!; seat.queue = []; seat.past = []; seat.hurtBy.clear(); seat.bot?.reset();
  }
  private startRound(): void {
    this.state.round++; this.state.winner = -1;
    this.state.pinatas.clear(); this.flying.clear(); this.stock();
    for (const [id, f] of this.list()) { const seat = this.seats.get(id)!; if (seat.handover) { seat.bot = null; seat.handover = undefined; } this.dress(id); this.place(id, f); }
    this.enter('countdown', MATCH.countdownTicks);
  }

  step(): void {
    const s = this.state; s.tick++;
    if (this.phase === 'loadout' && this.list().every(([, f]) => f.ready || !f.connected)) s.until = Math.min(s.until, s.tick + 1);
    for (const [id, f] of this.list()) this.advance(id, f);
    this.fly();
    if (this.phase === 'active') this.heal();
    for (const [id, f] of this.list()) { const { past } = this.seats.get(id)!; past.push({ tick: s.tick, x: f.x, y: f.y, z: f.z, crouch: f.crouch }); if (past.length > LAG.maxRewindTicks + 3) past.shift(); }
    if (this.phase === 'active') this.judge();
    if (!s.until || s.tick < s.until) return;
    if (this.phase === 'loadout') this.startRound();
    else if (this.phase === 'countdown') this.enter('active', MATCH.roundTicks);
    else if (this.phase === 'roundEnd') {
      const lead = s.score0 === s.score1 ? -1 : s.score0 > s.score1 ? 0 : 1;
      if (Math.max(s.score0, s.score1) >= MATCH.roundsToWin || s.round >= MATCH.maxRounds) {
        s.winner = lead; for (const [, f] of this.list()) f.ready = f.bot;
        this.enter('results', MATCH.resultsTicks);
      } else this.startRound();
    }
  }

  private advance(id: string, f: Fighter): void {
    const seat = this.seats.get(id)!;
    if (seat.bot) {
      if (!this.moving || !f.alive) return;
      const { seq } = f;
      this.apply(id, f, seat.bot.input(f, this.list().filter(([, o]) => o.team !== f.team && o.alive).map(([, o]) => o), this.map, this.nav, this.state.tick, this.map.kits.filter((_, i) => this.hasKit(i))));
      if (seat.handover) f.seq = seq; // the numbering is already the person's
      return;
    }
    // One input per tick on average, whatever the browser sends: a fast clock is no advantage.
    seat.credit = Math.min(4, seat.credit + 1);
    let n = seat.queue.length > 4 ? 2 : 1;
    if (seat.queue.length === 0) {
      if (++seat.silent > SILENT_TICKS && this.moving && f.alive) { const seq = f.seq; this.apply(id, f, { ...IDLE, seq, yaw: f.yaw, pitch: f.pitch, seen: this.state.tick }); f.seq = seq; }
      return;
    }
    seat.silent = 0;
    while (n-- > 0 && seat.credit >= 1 && seat.queue.length) { seat.credit--; this.apply(id, f, seat.queue.shift()!); }
  }
  private apply(id: string, f: Fighter, i: PlayerInput): void {
    f.seq = i.seq;
    if (!f.alive) return;
    if (!this.moving) { f.yaw = i.yaw; f.pitch = i.pitch; return; }
    stepMovement(f, i, this.map.blocks);
    const act = stepWeapon(f, i);
    if (act?.kind === 'shot') this.shoot(id, f, act.weapon, act.seed, i.seen);
    else if (act?.kind === 'throw') this.toss(id, f);
    else if (act?.kind === 'reload') this.emit({ e: 'reload', by: id });
  }

  /** Where someone was at the tick the shooter had on screen, never further back than the limit. */
  private then(id: string, now: Fighter, seen: number): Target {
    const { past } = this.seats.get(id)!; const at = Math.max(this.state.tick - LAG.maxRewindTicks, Math.min(this.state.tick, seen));
    for (let i = past.length - 1; i >= 0; i--) {
      const a = past[i]!; if (a.tick > at) continue;
      const b = past[i + 1] ?? { ...now, tick: this.state.tick, x: now.x, y: now.y, z: now.z, crouch: now.crouch };
      const k = b.tick === a.tick ? 0 : Math.min(1, (at - a.tick) / (b.tick - a.tick));
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, crouch: a.crouch };
    }
    return past[0] ?? now;
  }

  private shoot(id: string, f: Fighter, w: Weapon, seed: number, seen: number): void {
    const from = eyes(f);
    const foes = this.list().filter(([, o]) => o.team !== f.team && o.alive).map(([k, o]) => ({ id: k, at: this.then(k, o, seen) }));
    const hurt = new Map<string, { amount: number; head: boolean }>(); const to: number[] = [];
    if (w.slot === 2) {
      // A blade sweeps an arc instead of following a line.
      const d = direction(f.yaw, f.pitch); let best: string | null = null; let near = w.range;
      for (const o of foes) {
        const v = { x: o.at.x - from.x, y: o.at.y + heightOf(o.at) * 0.6 - from.y, z: o.at.z - from.z }; const n = Math.hypot(v.x, v.y, v.z) || 0.01;
        if (n < near && (v.x * d.x + v.y * d.y + v.z * d.z) / n > 0.72 && rayWorld(from, { x: v.x / n, y: v.y / n, z: v.z / n }, this.map.blocks, n) >= n - 0.05) { near = n; best = o.id; }
      }
      if (best) hurt.set(best, { amount: w.damage, head: false });
    } else for (const d of pelletsOf(f, w, seed)) {
      let far = rayWorld(from, d, this.map.blocks, w.range); let on: string | null = null; let head = false;
      for (const o of foes) { const h = rayFighter(from, d, o.at); if (h && h.distance < far) { far = h.distance; on = o.id; head = h.head; } }
      to.push(...[from.x + d.x * far, from.y + d.y * far, from.z + d.z * far].map((v) => Math.round(v * 100) / 100), on ? 1 : 0);
      if (on) { const h = hurt.get(on) ?? { amount: 0, head: false }; h.amount += damageAt(w, far) * (head ? w.head : 1); h.head ||= head; hurt.set(on, h); }
    }
    this.emit({ e: 'shot', by: id, w: w.id, to });
    for (const [on, h] of hurt) this.hurt(on, id, h.amount, h.head, w.id, from);
  }

  private hurt(on: string, by: string, raw: number, head: boolean, w: string, from: Vec): void {
    const f = this.state.fighters.get(on)!; const a = this.state.fighters.get(by);
    if (!f.alive || this.phase !== 'active') return;
    const amount = Math.min(f.hp, Math.max(1, Math.round(raw)));
    f.hp -= amount;
    const { hurtBy } = this.seats.get(on)!;
    if (a && by !== on) { a.damage += amount; hurtBy.set(by, (hurtBy.get(by) ?? 0) + amount); }
    this.emit({ e: 'hit', by, on, amount, head, from: [from.x, from.y, from.z] });
    if (f.hp > 0) return;
    f.alive = false; f.deaths++;
    if (a && by !== on) a.kills++;
    const helper = [...hurtBy].filter(([k, n]) => k !== by && n >= 25).sort((p, q) => q[1] - p[1])[0]?.[0];
    if (helper) this.state.fighters.get(helper)!.assists++;
    this.emit({ e: 'kill', by, on, w, head, ...(helper ? { assist: helper } : {}) });
  }

  /** Whoever is hurt and closest takes a kit. With full health it stays there for someone else. */
  private heal(): void {
    const s = this.state;
    for (const [i, at] of this.restock) if (s.tick >= at) { this.restock.delete(i); s.kits |= 1 << i; }
    this.map.kits.forEach((k: KitSpot, i) => {
      if (!this.hasKit(i)) return;
      let who: [string, Fighter] | null = null; let near: number = KIT.reach;
      for (const [id, f] of this.list()) {
        const d = Math.hypot(f.x - k.x, f.z - k.z);
        if (f.alive && f.hp < MAX_HP && f.y < KIT.height && d < near) { near = d; who = [id, f]; }
      }
      if (!who) return;
      const [id, f] = who as [string, Fighter]; const amount = Math.min(KITS[k.kind].heals, MAX_HP - f.hp);
      f.hp += amount; s.kits &= ~(1 << i); this.restock.set(i, s.tick + KIT.respawnTicks);
      this.emit({ e: 'heal', by: id, kit: i, amount });
    });
  }

  private toss(id: string, f: Fighter): void {
    const d = direction(f.yaw, f.pitch); const from = eyes(f); const state = new Pinata();
    // Starts in the hand, or before the wall in front of it.
    const reach = Math.min(0.5, Math.max(0, rayWorld(from, d, this.map.blocks, 1) - PINATA.size - 0.02));
    Object.assign(state, { x: from.x + d.x * reach, y: from.y + d.y * reach, z: from.z + d.z * reach, team: f.team });
    const key = `${id}:${f.shots}`;
    this.state.pinatas.set(key, state);
    this.flying.set(key, { state, by: id, team: f.team, fuse: PINATA.fuse, v: { x: d.x * PINATA.speed + f.vx * 0.5, y: d.y * PINATA.speed + PINATA.lift, z: d.z * PINATA.speed + f.vz * 0.5 } });
    this.emit({ e: 'throw', by: id });
  }
  private fly(): void {
    const r = PINATA.size;
    for (const [key, g] of this.flying) {
      const { state: p, v } = g; v.y -= 18 * DT;
      const inside = () => p.y < r || this.map.blocks.some((b) => Math.abs(p.x - b.x) < b.w / 2 + r && Math.abs(p.z - b.z) < b.d / 2 + r && p.y > b.y - r && p.y < b.y + b.h + r);
      // Thin things are never skipped: the way is walked in short steps.
      const n = Math.max(1, Math.ceil((Math.hypot(v.x, v.y, v.z) * DT) / 0.12));
      for (let k = 0; k < n; k++) for (const axis of ['x', 'y', 'z'] as const) {
        const d = (v[axis] * DT) / n; p[axis] += d;
        if (!inside()) continue;
        p[axis] -= d; v[axis] *= -PINATA.bounce;
        if (axis === 'y') { v.x *= 0.82; v.z *= 0.82; if (Math.abs(v.y) < 1) v.y = 0; }
      }
      if (--g.fuse > 0) continue;
      this.flying.delete(key); this.state.pinatas.delete(key);
      const at = { x: p.x, y: p.y + 0.1, z: p.z };
      this.emit({ e: 'boom', at: [at.x, at.y, at.z] });
      for (const [id, f] of this.list()) {
        if (!f.alive || (f.team === g.team && id !== g.by)) continue;
        const amount = Math.max(...[0.3, eyeOf(f)].map((h) => {
          const d = { x: f.x - at.x, y: f.y + h - at.y, z: f.z - at.z }; const n = Math.max(0.01, Math.hypot(d.x, d.y, d.z));
          if (n > PINATA.radius || rayWorld(at, { x: d.x / n, y: d.y / n, z: d.z / n }, this.map.blocks, n) < n - BODY.radius) return 0;
          return WEAPONS.pinata.damage * (1 - (n / PINATA.radius) * (1 - PINATA.minimum));
        }));
        if (amount > 0) this.hurt(id, g.by, amount * (id === g.by ? PINATA.selfDamage : 1), false, 'pinata', at);
      }
    }
  }

  /** Ends the round when a team is gone, or when time is up: then the healthier team takes it. */
  private judge(): void {
    const s = this.state; const alive = [0, 0]; const hp = [0, 0];
    for (const [, f] of this.list()) if (f.alive) { alive[f.team]!++; hp[f.team]! += f.hp; }
    const over = alive[0] === 0 || alive[1] === 0; const late = s.tick >= s.until;
    if (!over && !late) return;
    const [a, b] = over ? alive : hp;
    s.winner = a === b ? -1 : a! > b! ? 0 : 1;
    if (s.winner === 0) s.score0++; else if (s.winner === 1) s.score1++;
    this.enter('roundEnd', MATCH.roundEndTicks);
  }
}
