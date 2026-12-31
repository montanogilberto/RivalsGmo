import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import { matchMaker, type Server } from '@colyseus/core';
import { CODE_IN_USE, IDLE, encodeInput, type DuelState } from '@asalto/shared';
import { createApp } from '../src/app.ts';
import type { DuelRoom } from '../src/DuelRoom.ts';

const PORT = 28570; let server: Server;
type R = Room<unknown, DuelState>;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(ok: () => boolean, ms = 8000) { const t = Date.now(); while (!ok()) { if (Date.now() - t > ms) throw new Error('timeout'); await sleep(20); } }
const client = () => new Client(`http://localhost:${PORT}`);
const quiet = (r: unknown) => { (r as R).onMessage('*', () => undefined); return r as R; };
const quick = async (name: string, size = 3, character?: string) => quiet(await client().joinOrCreate('duel', { kind: 'quick', size, name, character }));

beforeAll(async () => { server = createApp({ joinsPerMinute: 40 }); await server.listen(PORT); });
afterAll(async () => { await server.gracefullyShutdown(false); });

describe('rooms over the network', () => {
  it('a public game starts at once with bots, and whoever arrives replaces one', async () => {
    const a = await quick('Ana <b>', 3, 'trol'); await until(() => a.state.phase === 'loadout'); expect(a.state.fighters.size).toBe(10);
    const b = await quick('Beto', 4, '<svg>'); expect(b.roomId).toBe(a.roomId); await until(() => !!b.state.fighters?.get(b.sessionId) && a.state.fighters.has(b.sessionId));
    expect(a.state.fighters.size).toBe(10); expect([...a.state.fighters.values()].filter((f) => !f.bot).map((f) => [f.name, f.team, f.character])).toEqual([['Ana b', 0, 'trol'], ['Beto', 1, 'gael']]);
    a.send('ready'); b.send('ready'); await until(() => b.state.phase === 'active', 9000);
    let seq = 0; const t = setInterval(() => a.send('in', encodeInput({ ...IDLE, seq: ++seq, forward: 0, side: 1, yaw: -Math.PI / 2, pitch: 0, seen: a.state.tick })), 33);
    const z = b.state.fighters.get(a.sessionId)!.z; await sleep(700); clearInterval(t); await sleep(200);
    expect(b.state.fighters.get(a.sessionId)!.z - z).toBeGreaterThan(1);
    expect(a.state.fighters.get(a.sessionId)!.z).toBe(b.state.fighters.get(a.sessionId)!.z);
    await b.leave(); await until(() => a.state.fighters.get(b.sessionId)!.bot); await a.leave();
  });
  it('ten people share one public game whatever size they ask for, and the next one opens another', async () => {
    const all: R[] = []; for (let i = 0; i < 10; i++) all.push(await quick(`P${i}`, 1 + (i % 5)));
    expect(new Set(all.map((r) => r.roomId)).size).toBe(1); await until(() => [...all[0]!.state.fighters.values()].every((f) => !f.bot));
    all.push(await quick('P10')); expect(all[10]!.roomId).not.toBe(all[0]!.roomId); await Promise.all(all.map((r) => r.leave()));
  });
  it('never plays with bots below five people', async () => {
    const a = quiet(await client().create('duel', { kind: 'bots', size: 1, name: 'A' })); await until(() => a.state.phase === 'loadout'); expect(a.state.fighters.size).toBe(6); await a.leave();
    const h = quiet(await client().create('duel', { kind: 'private', size: 1, name: 'H' })); await until(() => !!h.state.code);
    h.send('start'); await sleep(200); expect(h.state.phase).toBe('waiting');
    const g = quiet(await client().joinById(h.state.code, { name: 'G' })); h.send('start'); await until(() => h.state.phase === 'loadout'); expect([...h.state.fighters.values()].some((f) => f.bot)).toBe(false);
    await Promise.all([h.leave(), g.leave()]);
  });
  it('counts the people connected, in the menu and in a match', async () => {
    const count = async (id = '') => (await (await fetch(`http://localhost:${PORT}/online?id=${id}`)).json() as { people: number }).people;
    const before = await count(); expect(await count('abcdef0123')).toBe(before + 1); expect(await count('abcdef0123')).toBe(before + 1); expect(await count('<bad>')).toBe(before + 1);
    const a = await quick('A'); expect(await count()).toBe(before + 2); await a.leave(); await sleep(200); expect(await count()).toBe(before + 1);
  });
  it('a private room opens with its code only, and its host starts it', async () => {
    const h = quiet(await client().create('duel', { kind: 'private', size: 3, name: 'H' })); await until(() => !!h.state.code);
    expect(h.state.code).toMatch(/^[A-Z2-9]{6}$/);
    const g = quiet(await client().joinById(h.state.code, { name: 'G' })); const q = await quick('Q'); expect(q.roomId).not.toBe(h.roomId);
    g.send('start'); await sleep(200); expect(h.state.phase).toBe('waiting');
    h.send('start'); await until(() => g.state.phase === 'loadout'); expect(g.state.fighters.size).toBe(6);
    const late = quiet(await client().joinById(h.state.code, { name: 'late' })); await until(() => h.state.fighters.has(late.sessionId)); expect(h.state.fighters.size).toBe(6);
    await Promise.all([h.leave(), g.leave(), q.leave(), late.leave()]);
  });
  it('everyone sees the character each one picked; it can change only before the match, and bots keep their masks', async () => {
    const h = quiet(await client().create('duel', { kind: 'private', size: 3, name: 'H', character: 'robot' })); await until(() => !!h.state.code);
    const g = quiet(await client().joinById(h.state.code, { name: 'G', character: '../x' })); const seen = (id: string) => h.state.fighters.get(id)?.character;
    await until(() => !!seen(g.sessionId)); expect(seen(h.sessionId)).toBe('robot'); expect(seen(g.sessionId)).toBe('gael');
    g.send('character', 'chaman'); await until(() => seen(g.sessionId) === 'chaman');
    h.send('start'); await until(() => h.state.phase === 'loadout'); g.send('character', 'trol'); await sleep(200); expect(seen(g.sessionId)).toBe('chaman');
    const bots = [...h.state.fighters.values()].filter((f) => f.bot); expect(bots.length).toBe(4); expect(bots.every((f) => f.character === '')).toBe(true);
    await Promise.all([h.leave(), g.leave()]);
  });
  it('a private room opens again under its own code, never twice at once and never under a bad one', async () => {
    const code = 'AB23CD'; const open = () => client().create('duel', { kind: 'private', size: 3, name: 'H', code });
    const h = quiet(await open()); await until(() => !!h.state.code); expect([h.roomId, h.state.code, h.state.kind]).toEqual([code, code, 'private']);
    await expect(open()).rejects.toMatchObject({ code: CODE_IN_USE });
    const g = quiet(await client().joinById(code, { name: 'G' })); await Promise.all([h.leave(), g.leave()]); await sleep(300);
    await expect(client().joinById(code, { name: 'G' })).rejects.toMatchObject({ code: 522 });
    const again = quiet(await open()); expect(again.roomId).toBe(code); await again.leave();
    const bad = quiet(await client().create('duel', { kind: 'private', size: 3, name: 'H', code: '../../x' })); expect(bad.roomId).toMatch(/^[A-Z2-9]{6}$/); await bad.leave();
    const pub = quiet(await client().create('duel', { kind: 'quick', name: 'H', code: 'QQQQQQ' })); expect(pub.roomId).not.toBe('QQQQQQ'); await pub.leave();
  });
  it('a private room goes back to waiting after the results, open to others; a practice closes', async () => {
    const finish = async (r: R) => { await until(() => r.state.phase === 'loadout'); const { state } = matchMaker.getLocalRoomById(r.roomId) as DuelRoom; Object.assign(state, { phase: 'results', until: state.tick + 15 }); await until(() => r.state.phase === 'results'); };
    const h = quiet(await client().create('duel', { kind: 'private', size: 3, name: 'H' })); const g = quiet(await client().joinById(h.roomId, { name: 'G' })); h.send('start');
    await finish(h); await until(() => h.state.phase === 'waiting'); expect([...h.state.fighters.keys()].sort()).toEqual([h.sessionId, g.sessionId].sort());
    const late = quiet(await client().joinById(h.roomId, { name: 'late' })); await until(() => h.state.fighters.size === 3); h.send('start'); await until(() => g.state.phase === 'loadout');
    await Promise.all([h.leave(), g.leave(), late.leave()]);
    const p = quiet(await client().create('duel', { kind: 'bots', size: 3, name: 'P' })); p.reconnection.enabled = false; let closed = false; p.onLeave(() => { closed = true; }); await finish(p); await until(() => closed);
  });
  it('gets the seat back after a cut', async () => {
    const a = quiet(await client().create('duel', { kind: 'bots', size: 1, name: 'A' })); await until(() => a.state.phase === 'loadout');
    const token = a.reconnectionToken; a.reconnection.enabled = false; a.connection.close(4010); await sleep(300);
    const back = quiet(await client().reconnect(token)); await until(() => back.state?.fighters?.get(a.sessionId)?.connected === true);
    expect(back.sessionId).toBe(a.sessionId); await back.leave();
  });
  it('limits how often one address can try codes', async () => {
    const codes = await Promise.all(Array.from({ length: 60 }, () => fetch(`http://localhost:${PORT}/matchmake/joinById/ZZZZZZ`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then((r) => r.status)));
    expect(codes.filter((c) => c === 429).length).toBeGreaterThan(10);
  });
});
