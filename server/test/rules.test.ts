import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BODY, DuelState, IDLE, KIT, KITS, MAPS, MAP_IDS, MATCH, MOVE, WEAPONS, copyBody, decodeInput, encodeInput, equip, eyes, fits, newBody, rayWorld, stepMovement, stepWeapon,
  type Body, type Fighter, type Fx, type InputWire, type PlayerInput,
} from '@asalto/shared';
import { Bot } from '../src/Bot.ts';
import { Match } from '../src/Match.ts';
import { Nav } from '../src/Nav.ts';

const input = (o: Partial<PlayerInput> = {}): PlayerInput => ({ ...IDLE, seq: 1, yaw: 0, pitch: 0, seen: 0, ...o });
const open = { x: 0, y: 0, z: 0 };

/** 1v1 on an empty stretch, both controlled by the test, already fighting. */
function duel() {
  const fx: Fx[] = []; const state = new DuelState(); const m = new Match(state, 'astillero', 'normal', (e) => fx.push(e));
  const a = m.add('a', 'A', { primary: 'cenzontle', secondary: 'colibri' }); const b = m.add('b', 'B', {});
  m.begin(); m.ready('a'); m.ready('b');
  while (state.phase !== 'active') m.step();
  Object.assign(a, { x: -20, z: -13 }); Object.assign(b, { x: -14, z: -13.5, crouch: false });
  let seq = 100;
  const send = (id: string, o: Partial<PlayerInput>) => m.push(id, encodeInput(input({ seq: ++seq, seen: state.tick, ...o })));
  const aimAt = (f: Fighter, t: { x: number; y: number; z: number }, h: number) => { const e = eyes(f); return { yaw: Math.atan2(-(t.x - e.x), -(t.z - e.z)), pitch: Math.atan2(t.y + h - e.y, Math.hypot(t.x - e.x, t.z - e.z)) }; };
  return { m, state, fx, a, b, send, aimAt };
}

describe('movement', () => {
  const run = (b: Body, i: Partial<PlayerInput>, n: number, boxes = [] as Parameters<typeof stepMovement>[2]) => { for (let k = 0; k < n; k++) stepMovement(b, input(i), boxes); };
  it('reaches walking and sprinting speed and never goes faster', () => {
    const b = newBody(); run(b, { forward: 1 }, 30); expect(Math.hypot(b.vx, b.vz)).toBeCloseTo(MOVE.walk, 1);
    run(b, { forward: Math.SQRT1_2, side: Math.SQRT1_2, sprint: true }, 60); expect(Math.hypot(b.vx, b.vz)).toBeLessThanOrEqual(MOVE.sprint + 0.01);
  });
  it('jumps over low cover but not over a container', () => {
    const top = MOVE.jump ** 2 / (2 * MOVE.gravity); expect(top).toBeGreaterThan(1.2); expect(top).toBeLessThan(2.4);
  });
  it('slides from a sprint, once per cooldown', () => {
    const b = newBody(); run(b, { forward: 1, sprint: true }, 30); run(b, { forward: 1, crouch: true }, 1);
    expect(Math.hypot(b.vx, b.vz)).toBeGreaterThan(MOVE.sprint + 1); run(b, { crouch: true }, 40); expect(Math.hypot(b.vx, b.vz)).toBeLessThan(MOVE.crouch + 0.1);
  });
  it('climbs steps, stops at walls and cannot stand up under a low roof', () => {
    const step = { x: 0, y: 0, z: -3, w: 4, h: 0.45, d: 2 }; const wall = { x: 0, y: 0, z: -8, w: 4, h: 3, d: 1 };
    const b = newBody(); let high = 0; for (let k = 0; k < 90; k++) { run(b, { forward: 1 }, 1, [step, wall]); high = Math.max(high, b.y); }
    expect(high).toBeCloseTo(0.45); expect(b.z).toBeCloseTo(-7.5 + BODY.radius, 2);
    const c = newBody(); c.crouch = true; run(c, {}, 3, [{ x: 0, y: 1.4, z: 0, w: 3, h: 1, d: 3 }]); expect(c.crouch).toBe(true);
  });
  it('gives the same result when the same inputs are replayed', () => {
    const a = newBody(); const boxes = MAPS.cantera.blocks; a.x = -20; equip(a); const b = newBody(); copyBody(b, a);
    for (const who of [a, b]) for (let k = 0; k < 300; k++) { const i = decodeInput(encodeInput(input({ seq: k + 1, forward: 1, side: Math.sin(k / 9), yaw: k / 40, jump: k % 50 === 0, sprint: true, fire: k % 3 === 0 })))!; stepMovement(who, i, boxes); stepWeapon(who, i); }
    expect(b).toEqual(a);
  });
});

describe('untrusted input', () => {
  it('rejects malformed messages and limits the rest', () => {
    for (const bad of [null, {}, [], [1, 2], [1, NaN, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, Infinity, 0, 0, 0], ['1', 0, 0, 0, 0, 0, 0, 0], [-1, 0, 0, 0, 0, 0, 0, 0]]) expect(decodeInput(bad)).toBeNull();
    const i = decodeInput([1, 9999, 9999, 0, 50, 9, 77, 0] as InputWire)!;
    expect(Math.hypot(i.forward, i.side)).toBeCloseTo(1); expect(Math.abs(i.pitch)).toBeLessThan(Math.PI / 2); expect(i.slot).toBe(-1);
  });
  it('sending inputs faster does not move anyone faster', () => {
    const { m, a, send } = duel(); a.x = -21; a.z = 14;
    for (let k = 0; k < 30; k++) { for (let n = 0; n < 6; n++) send('a', { forward: 1, sprint: true }); m.step(); }
    expect(14 - a.z).toBeLessThan(MOVE.sprint * 1.2);
  });
});

describe('weapons', () => {
  it('keeps the cadence, empties the magazine and reloads', () => {
    const b = newBody(); equip(b); let shots = 0;
    for (let k = 0; k < 30; k++) if (stepWeapon(b, input({ fire: true }))?.kind === 'shot') shots++;
    expect(shots).toBe(10);
    while (b.ammo0 > 0) stepWeapon(b, input({ fire: true }));
    for (let k = 0; k < WEAPONS.cenzontle.reload + 5; k++) stepWeapon(b, input());
    expect([b.ammo0, b.spare0]).toEqual([30, 90]);
  });
  it('a semi-automatic needs one pull per shot', () => {
    const b = newBody(); equip(b); b.slot = 1; let shots = 0;
    for (let k = 0; k < 40; k++) if (stepWeapon(b, input({ fire: true }))?.kind === 'shot') shots++;
    expect(shots).toBe(1);
  });
});

describe('combat', () => {
  it('hits what is in the sights, more in the head, and never through a wall', () => {
    const { m, a, b, send, aimAt, fx } = duel(); a.crouch = false;
    send('a', { aim: true, ...aimAt(a, b, 1) }); m.step(); send('a', { aim: true, fire: true, ...aimAt(a, b, 1) }); m.step();
    expect(b.hp).toBe(88);
    for (let k = 0; k < 4; k++) { send('a', { aim: true, ...aimAt(a, b, 1.6) }); m.step(); }
    send('a', { aim: true, fire: true, ...aimAt(a, b, 1.6) }); m.step(); expect(b.hp).toBe(69);
    Object.assign(b, { x: -14, z: 0 }); Object.assign(a, { x: -22, z: 0 });
    for (let k = 0; k < 12; k++) { send('a', { fire: true, ...aimAt(a, b, 1) }); m.step(); }
    expect(b.hp).toBe(69); expect(fx.filter((f) => f.e === 'hit')).toHaveLength(2);
  });
  it('judges a shot by what the shooter saw, up to the limit', () => {
    const shot = (late: number) => {
      const { m, state, a, b, send, aimAt } = duel(); b.x = -14; b.z = -13.5;
      for (let k = 0; k < 10; k++) { send('a', { aim: true, ...aimAt(a, b, 1) }); m.step(); }
      const old = { x: b.x, y: b.y, z: b.z }; const tick = state.tick;
      b.z += 3; for (let k = 0; k < late; k++) { send('a', { aim: true, ...aimAt(a, old, 1) }); m.step(); }
      send('a', { aim: true, fire: true, seen: tick, ...aimAt(a, old, 1) }); m.step(); return b.hp;
    };
    expect(shot(5)).toBe(88); expect(shot(30)).toBe(100);
  });
  it('no damage between teammates', () => {
    const { m, a, b, send, aimAt } = duel(); b.team = a.team; send('a', { fire: true, ...aimAt(a, b, 1) }); m.step(); expect(b.hp).toBe(100);
  });
  it('a piñata hurts nearby and its thrower half as much', () => {
    const { m, a, b, send } = duel(); Object.assign(b, { x: -19 }); send('a', { slot: 3 }); m.step();
    for (let k = 0; k < 12; k++) { send('a', { pitch: -1.5 }); m.step(); }
    send('a', { fire: true, pitch: -1.5 }); m.step(); for (let k = 0; k < 60; k++) m.step();
    expect(b.hp).toBeLessThan(60); expect(a.hp).toBeGreaterThan(b.hp); expect(a.hp).toBeLessThan(100); expect(a.throws).toBe(0);
  });
});

describe('kits', () => {
  const at = (kind: string) => { const i = MAPS.astillero.kits.findIndex((k) => k.kind === kind); const { x, z } = MAPS.astillero.kits[i]!; return { i, x, z }; };
  it('give life back, never above the maximum, and return after a while', () => {
    const { m, state, a, fx } = duel(); const { i, x, z } = at('medkit'); const full = state.kits; const there = () => (state.kits & (1 << i)) !== 0;
    Object.assign(a, { x, z, hp: 30 }); m.step(); expect(a.hp).toBe(30 + KITS.medkit.heals); expect(there()).toBe(false);
    expect(fx.filter((f) => f.e === 'heal')).toEqual([{ e: 'heal', by: 'a', kit: i, amount: KITS.medkit.heals }]);
    m.step(); expect(a.hp).toBe(70); a.hp = 90; for (let k = 0; k < KIT.respawnTicks - 2; k++) m.step(); expect(there()).toBe(false);
    m.step(); expect(a.hp).toBe(100); a.x -= 5; for (let k = 0; k <= KIT.respawnTicks; k++) m.step(); expect(state.kits).toBe(full);
  });
  it('stay for whoever needs them: not for full health, the fallen or someone overhead', () => {
    const { m, state, a } = duel(); const { x, z } = at('sphere'); const full = state.kits; const hold = (o: object) => { Object.assign(a, { x, z, y: 0, ...o }); m.step(); return state.kits; };
    expect(hold({ hp: 100 })).toBe(full); expect(hold({ hp: 50, y: 2.6, vy: 0 })).toBe(full); expect(hold({ hp: 50 })).not.toBe(full); expect(a.hp).toBe(50 + KITS.sphere.heals);
    const d = duel(); Object.assign(d.a, { x, z, hp: 0, alive: false }); d.m.step(); expect(d.state.kits).toBe(full);
  });
  it('the closest takes it, and every round starts with all of them', () => {
    const { m, state, a, b } = duel(); const { x, z } = at('medkit'); const full = state.kits; Object.assign(a, { x: x + 0.9, z, hp: 50 }); Object.assign(b, { x: x + 0.1, z, hp: 50 }); m.step(); expect([a.hp, b.hp]).toEqual([50, 90]);
    b.hp = 0; b.alive = false; while (state.phase !== 'countdown') m.step(); expect(state.kits).toBe(full);
  });
});

describe('rounds', () => {
  it('first to five wins the match, then it can be played again', () => {
    const { m, state, b } = duel(); const phases = new Set<string>();
    for (let k = 0; k < 9000 && state.phase !== 'results'; k++) { phases.add(state.phase); if (state.phase === 'active') { b.hp = 0; b.alive = false; } m.step(); }
    expect([state.phase, state.score0, state.score1, state.winner]).toEqual(['results', 5, 0, 0]); expect([...phases]).toEqual(['active', 'roundEnd', 'countdown']);
    m.begin(); expect([state.phase, state.score0, state.round]).toEqual(['loadout', 0, 0]);
  });
  it('when time is up the healthier team wins, and equal health is a draw', () => {
    const { m, state, b } = duel(); b.hp = 60; for (let k = 0; k <= MATCH.roundTicks; k++) m.step(); expect([state.score0, state.score1]).toEqual([1, 0]);
    const d = duel(); for (let k = 0; k <= MATCH.roundTicks; k++) d.m.step(); expect([d.state.score0, d.state.score1, d.state.winner]).toEqual([0, 0, -1]);
  });
  it('a bot takes the place of whoever leaves', () => { const { m, state } = duel(); m.remove('b'); expect(state.fighters.size).toBe(2); expect(state.fighters.get('b')!.bot).toBe(true); });
});

describe('people take the places of bots', () => {
  function filled(size = 3) {
    const state = new DuelState(); state.size = size; const m = new Match(state, 'astillero', 'normal', () => undefined); m.add('a', 'A', {}); m.begin(); m.ready('a'); return { state, m };
  }
  const teams = (s: DuelState) => [0, 1].map((t) => [...s.fighters.values()].filter((f) => !f.bot && f.team === t).length);
  it('one bot out per person in, teams even, until no bot is left', () => {
    const { state, m } = filled(); while (state.phase !== 'active') m.step();
    for (let n = 2; n <= 6; n++) { expect(m.replaceBot(`p${n}`, `P${n}`, {})).not.toBeNull(); expect(state.fighters.size).toBe(6); expect(m.humans).toBe(n); const [x, y] = teams(state); expect(Math.abs(x! - y!)).toBeLessThanOrEqual(1); }
    expect(m.replaceBot('late', 'Late', {})).toBeNull();
  });
  it('the bot keeps playing until the newcomer moves, and their numbering is respected', () => {
    const { state, m } = filled(); while (state.phase !== 'active') m.step();
    const f = m.replaceBot('b', 'B', {})!; const from = { x: f.x, z: f.z }; let seq = 0;
    const send = (o: Partial<PlayerInput> = {}) => m.push('b', encodeInput(input({ seq: ++seq, seen: state.tick, ...o })));
    for (let k = 0; k < 45; k++) { send(); m.step(); }
    expect(Math.hypot(f.x - from.x, f.z - from.z)).toBeGreaterThan(1); expect(f.seq).toBe(seq);
    f.hp = 100; f.alive = true; send({ yaw: 1.5, crouch: true }); m.step(); expect(f.yaw).toBeCloseTo(1.5, 2); expect(f.seq).toBe(seq);
    m.step(); expect(f.yaw).toBeCloseTo(1.5, 2);
  });
  it('after the results the people stay together, without bots, and can play again', () => {
    const { state, m } = filled(); m.replaceBot('b', 'B', {});
    for (let k = 0; k < 60_000 && state.phase !== 'results'; k++) m.step();
    m.regroup(); expect([state.phase, state.until, state.score0, state.score1, state.round]).toEqual(['waiting', 0, 0, 0, 0]);
    expect([...state.fighters.keys()].sort()).toEqual(['a', 'b']); expect([...state.fighters.values()].every((f) => f.alive && !f.ready && f.kills === 0)).toBe(true);
    m.add('c', 'C', {}); m.begin(); expect([state.phase, state.fighters.size]).toEqual(['loadout', 6]); expect([...state.fighters.values()].filter((f) => f.team === 0)).toHaveLength(3);
    m.regroup(); expect(state.phase).toBe('loadout');
  });
  it('a match goes on to its end while people come and go', () => {
    const { state, m } = filled(5); let n = 0;
    for (let k = 0; k < 60_000 && state.phase !== 'results'; k++) { m.step(); if (k % 97 === 0) m.replaceBot(`p${++n}`, 'P', {}); if (k % 97 === 60) m.remove(`p${n}`); }
    expect(state.phase).toBe('results'); expect(state.fighters.size).toBe(10);
  });
});

describe('maps', () => {
  for (const id of MAP_IDS) it(`${id} is fair, and every spawn is free and connected`, () => {
    const map = MAPS[id]; const nav = new Nav(map);
    for (const b of map.blocks) expect(map.blocks.some((o) => Math.abs(o.x + b.x) < 1e-6 && Math.abs(o.z + b.z) < 1e-6 && o.h === b.h && o.y === b.y && o.w === b.w)).toBe(true);
    for (const s of map.spawns.flat()) expect(fits(s.x, 0, s.z, BODY.stand, map.blocks)).toBe(true);
    for (const s of map.spawns[0]) expect(nav.path({ ...open, ...s }, map.spawns[1][0]!).length).toBeGreaterThan(0);
    expect(map.kits.length).toBeGreaterThan(0); expect(map.kits.length).toBeLessThanOrEqual(8);
    for (const k of map.kits) { expect(fits(k.x, 0, k.z, BODY.stand, map.blocks)).toBe(true); expect(nav.path({ ...open, ...map.spawns[0][0]! }, k).length).toBeGreaterThan(0); expect(map.kits.some((o) => o.kind === k.kind && o.x === -k.x && o.z === -k.z)).toBe(true); }
    // Nobody can be shot at the first instant of a round.
    for (const s of map.spawns[0]) for (const o of map.spawns[1]) { const d = { x: o.x - s.x, z: o.z - s.z }; const n = Math.hypot(d.x, d.z); expect(rayWorld({ x: s.x, y: 1.6, z: s.z }, { x: d.x / n, y: 0, z: d.z / n }, map.blocks, n)).toBeLessThan(n); }
  });
});

describe('bots', () => {
  // The same matches every time: a round may be won on the clock, so with free dice a 1v1 can end with hardly any kills.
  beforeEach(() => { let a = 1; vi.spyOn(Math, 'random').mockImplementation(() => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }); });
  afterEach(() => { vi.restoreAllMocks(); });
  it('with someone in sight, never keeps an empty weapon while the other one has rounds', () => {
    const { m, state, a, b, aimAt } = duel(); const nav = new Nav(m.map); Object.assign(a, aimAt(a, b, 1.2));
    const slot = (o: Partial<Fighter>) => { Object.assign(a, o); return new Bot('normal').input(a, [b], m.map, nav, state.tick).slot; };
    expect(slot({ slot: 0, ammo0: 0, spare0: 20, ammo1: 12, spare1: 0 })).toBe(1);
    expect(slot({ slot: 1, ammo0: 0, spare0: 20, ammo1: 0, spare1: 0 })).toBe(0);
    expect(slot({ slot: 0, ammo0: 0, spare0: 20, ammo1: 0, spare1: 0 })).toBe(-1); // stays, and the weapon reloads by itself
  });
  for (const [map, size] of [['astillero', 1], ['cantera', 3], ['astillero', 5], ...MAP_IDS.slice(2).map((id) => [id, 3] as const)] as const) it(`${size}v${size} on ${map} plays to the end`, () => {
    const state = new DuelState(); state.size = size; const fx: Fx[] = []; const m = new Match(state, map, 'normal', (e) => fx.push(e)); m.begin();
    let ticks = 0; let slowest = 0; while (state.phase !== 'results' && ticks < 60_000) { const t = performance.now(); m.step(); slowest = Math.max(slowest, performance.now() - t); ticks++; for (const f of state.fighters.values()) expect(Math.abs(f.x) <= m.map.halfX && Math.abs(f.z) <= m.map.halfZ && f.y >= 0).toBe(true); }
    const kills = fx.filter((f) => f.e === 'kill').length;
    console.log(`${size}v${size} ${map}: ${state.score0}-${state.score1}, ${state.round} rounds, ${kills} kills, ${(ticks / 30 / state.round).toFixed(0)} s per round, slowest tick ${slowest.toFixed(1)} ms`);
    expect(state.phase).toBe('results'); expect(kills).toBeGreaterThan(4);
  });
});
