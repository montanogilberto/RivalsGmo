import { Client, type Room } from '@colyseus/sdk';
import { CODE_IN_USE, TICK_RATE, encodeInput, type DuelState, type Fx, type JoinOptions, type Loadout, type Phase, type PlayerInput } from '@asalto/shared';
import { knownRoom, remember, rooms, type Known } from '../utils/rooms';
import { Store } from '../utils/store';

/** Where the game server is. Empty = the page's own origin, as in the dev proxy and in the container. */
export const SERVER = (import.meta.env.VITE_GAME_SERVER_URL as string | undefined)?.replace(/\/$/, '') || window.location.origin;
const TOKEN = 'asalto.reconnect';
type GameRoom = Room<unknown, DuelState>;

export interface FighterView { id: string; name: string; avatar: string; character: string; team: number; bot: boolean; host: boolean; connected: boolean; ready: boolean; alive: boolean; hp: number; kills: number; deaths: number; assists: number; damage: number }
export interface View { phase: Phase; /** A private room, which outlives its matches. */ lasting: boolean; map: string; size: number; code: string; round: number; score: [number, number]; winner: number; seconds: number; me: FighterView; fighters: FighterView[] }
export type Status = 'off' | 'joining' | 'on' | 'reconnecting';

/** Only what the interface draws, so React works when something visible changes and not thirty times a second. */
function toView(s: DuelState, id: string): View | null {
  const fighters = ([...s.fighters.entries()] as [string, DuelState['fighters'] extends { get(k: string): infer F } ? NonNullable<F> : never][]).map(([key, f]) => ({ id: key, name: f.name, avatar: f.avatar, character: f.character, team: f.team, bot: f.bot, host: f.host, connected: f.connected, ready: f.ready, alive: f.alive, hp: f.hp, kills: f.kills, deaths: f.deaths, assists: f.assists, damage: f.damage }));
  const me = fighters.find((f) => f.id === id);
  if (!me) return null;
  return { phase: s.phase as Phase, lasting: s.kind === 'private', map: s.map, size: s.size, code: s.code, round: s.round, score: [s.score0, s.score1], winner: s.winner, seconds: s.until ? Math.max(0, Math.ceil((s.until - s.tick) / TICK_RATE)) : 0, me, fighters };
}

type Me = Omit<JoinOptions, 'kind' | 'size' | 'level' | 'map' | 'code'>;
/** The room is not there, or its door is closed: the server says the same for both. */
const isGone = (e: unknown): boolean => (e as { code?: number }).code === 522;

class Session {
  readonly status = new Store<Status>('off');
  readonly view = new Store<View | null>(null);
  readonly error = new Store<string | null>(null);
  readonly ping = new Store(0);
  onState: ((s: DuelState) => void) | null = null;
  onFx: ((fx: Fx[]) => void) | null = null;
  private room: GameRoom | null = null;
  private key = ''; private saved = '';
  private timer: ReturnType<typeof setInterval> | null = null;

  get state(): DuelState | null { return this.room?.state ?? null; }
  get id(): string { return this.room?.sessionId ?? ''; }

  async join(o: JoinOptions, code?: string): Promise<void> {
    if (this.status.get() !== 'off') return;
    this.status.set('joining'); this.error.set(null);
    try {
      const c = new Client(SERVER);
      this.attach(await (code ? c.joinById(code, o) : o.kind === 'quick' ? c.joinOrCreate('duel', o) : c.create('duel', o)) as unknown as GameRoom);
    } catch (e) { this.fail(e, !!code); }
  }
  private fail(e: unknown, code: boolean): void {
    this.status.set('off');
    const { code: n } = e as { code?: number };
    this.error.set(n === CODE_IN_USE ? 'La sala está llena o está terminando su partida. Intenta en unos segundos.' : n === 429 ? 'Demasiados intentos. Espera un minuto.' : n === 4503 ? 'El servidor está lleno. Intenta en un momento.' : code ? 'No encontramos esa sala, o ya no tiene lugar. Revisa el código.' : 'No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.');
  }
  /** This device's own room, with places for bots, which opens on its invitation. */
  invite(o: Me): Promise<void> { return this.enter({ ...rooms.get().own, size: 3 }, o); }
  /** By code: a room this device knows is opened again if nobody is in it; any other has to be open. */
  visit(code: string, o: Me): Promise<void> { const room = knownRoom(code); return room ? this.enter(room, o) : this.join({ ...o, kind: 'private', size: 1, level: 'normal' }, code); }
  /** Goes into a room that always has the same code, whoever arrives first. */
  async enter({ code, size }: Known, me: Me & Pick<JoinOptions, 'level' | 'map'>): Promise<void> {
    if (this.status.get() !== 'off') return;
    this.status.set('joining'); this.error.set(null);
    const c = new Client(SERVER); const o: JoinOptions = { level: 'normal', ...me, kind: 'private', size, code };
    for (let i = 0; ; i++) {
      try { this.attach(await c.joinById(code, o) as unknown as GameRoom); return; } catch (e) {
        if (!isGone(e)) { this.fail(e, true); return; }
      }
      try { this.attach(await c.create('duel', o) as unknown as GameRoom); return; } catch (e) {
        // Two people arrived at once and the other one opened it, or it is full: try the door again.
        if ((e as { code?: number }).code !== CODE_IN_USE || i >= 2) { this.fail(e, true); return; }
      }
      await new Promise((r) => setTimeout(r, 700));
    }
  }
  /** After a page reload: back to the same seat, if the server still holds it. */
  async restore(): Promise<void> {
    const token = sessionStorage.getItem(TOKEN);
    if (!token || this.status.get() !== 'off') return;
    this.status.set('reconnecting');
    for (let i = 0; i < 4; i++) {
      try { this.attach(await new Client(SERVER).reconnect(token) as unknown as GameRoom); return; } catch { await new Promise((r) => setTimeout(r, 600)); }
    }
    sessionStorage.removeItem(TOKEN); this.status.set('off');
  }
  private attach(room: GameRoom): void {
    this.room = room; this.key = ''; this.saved = '';
    Object.assign(room.reconnection, { minUptime: 0, maxRetries: 40, minDelay: 250, maxDelay: 1500 });
    sessionStorage.setItem(TOKEN, room.reconnectionToken);
    room.onMessage('fx', (fx: Fx[]) => this.onFx?.(fx));
    room.onDrop(() => this.status.set('reconnecting'));
    // The SDK stores the new token only after this listener returns.
    room.onReconnect(() => { queueMicrotask(() => sessionStorage.setItem(TOKEN, room.reconnectionToken)); this.status.set('on'); });
    room.onError((code, message) => console.warn('[session]', code, message));
    room.onLeave(() => { if (this.room !== room) return; const over = this.view.get()?.phase === 'results'; this.clear(); if (!over) this.error.set('Se perdió la conexión con la partida.'); });
    room.onStateChange((s) => {
      if (this.room !== room) return;
      this.onState?.(s);
      const view = toView(s, room.sessionId); const key = JSON.stringify(view);
      if (key !== this.key) { this.key = key; this.view.set(view); }
      if (s.kind === 'private' && s.code && this.saved !== s.code) { this.saved = s.code; remember(s.code, s.size); }
      if (this.status.get() === 'joining' || !this.timer) { this.status.set('on'); this.timer ??= setInterval(() => { if (room.connection.isOpen) room.ping((ms) => this.ping.set(Math.round(ms))); }, 2000); }
    });
  }
  private clear(): void {
    this.room = null; if (this.timer) clearInterval(this.timer); this.timer = null;
    sessionStorage.removeItem(TOKEN); this.view.set(null); this.status.set('off');
  }
  send(type: 'ready' | 'start'): void;
  send(type: 'loadout', value: Loadout): void;
  send(type: 'character', value: string): void;
  send(type: string, value: unknown = null): void { this.room?.send(type, value); }
  input(i: PlayerInput): void { if (this.room && this.status.get() === 'on' && this.room.connection.isOpen) this.room.send('in', encodeInput(i)); }
  async leave(): Promise<void> { const room = this.room; if (!room) return; this.clear(); await Promise.race([room.leave(), new Promise((r) => setTimeout(r, 1500))]); }
}
export const session = new Session();
