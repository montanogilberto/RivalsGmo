import { Client, type Room } from '@colyseus/sdk';
import { TICK_RATE, encodeInput, type DuelState, type Fx, type JoinOptions, type Loadout, type Phase, type PlayerInput } from '@asalto/shared';
import { Store } from '../utils/store';

/** Where the game server is. Empty = the page's own origin, as in the dev proxy and in the container. */
export const SERVER = (import.meta.env.VITE_GAME_SERVER_URL as string | undefined)?.replace(/\/$/, '') || window.location.origin;
const TOKEN = 'asalto.reconnect';
type GameRoom = Room<unknown, DuelState>;

export interface FighterView { id: string; name: string; avatar: string; character: string; team: number; bot: boolean; host: boolean; connected: boolean; ready: boolean; alive: boolean; hp: number; kills: number; deaths: number; assists: number; damage: number }
export interface View { phase: Phase; map: string; size: number; code: string; round: number; score: [number, number]; winner: number; seconds: number; me: FighterView; fighters: FighterView[] }
export type Status = 'off' | 'joining' | 'on' | 'reconnecting';

/** Only what the interface draws, so React works when something visible changes and not thirty times a second. */
function toView(s: DuelState, id: string): View | null {
  const fighters = ([...s.fighters.entries()] as [string, DuelState['fighters'] extends { get(k: string): infer F } ? NonNullable<F> : never][]).map(([key, f]) => ({ id: key, name: f.name, avatar: f.avatar, character: f.character, team: f.team, bot: f.bot, host: f.host, connected: f.connected, ready: f.ready, alive: f.alive, hp: f.hp, kills: f.kills, deaths: f.deaths, assists: f.assists, damage: f.damage }));
  const me = fighters.find((f) => f.id === id);
  if (!me) return null;
  return { phase: s.phase as Phase, map: s.map, size: s.size, code: s.code, round: s.round, score: [s.score0, s.score1], winner: s.winner, seconds: s.until ? Math.max(0, Math.ceil((s.until - s.tick) / TICK_RATE)) : 0, me, fighters };
}

class Session {
  readonly status = new Store<Status>('off');
  readonly view = new Store<View | null>(null);
  readonly error = new Store<string | null>(null);
  readonly ping = new Store(0);
  onState: ((s: DuelState) => void) | null = null;
  onFx: ((fx: Fx[]) => void) | null = null;
  private room: GameRoom | null = null;
  private key = '';
  private timer: ReturnType<typeof setInterval> | null = null;

  get state(): DuelState | null { return this.room?.state ?? null; }
  get id(): string { return this.room?.sessionId ?? ''; }

  async join(o: JoinOptions, code?: string): Promise<void> {
    if (this.status.get() !== 'off') return;
    this.status.set('joining'); this.error.set(null);
    try {
      const c = new Client(SERVER);
      this.attach(await (code ? c.joinById(code, o) : o.kind === 'quick' ? c.joinOrCreate('duel', o) : c.create('duel', o)) as unknown as GameRoom);
    } catch (e) {
      this.status.set('off');
      const { code: n } = e as { code?: number };
      this.error.set(n === 429 ? 'Demasiados intentos. Espera un minuto.' : n === 4503 ? 'El servidor está lleno. Intenta en un momento.' : code ? 'No encontramos esa sala, o ya no tiene lugar. Revisa el código.' : 'No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.');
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
    this.room = room; this.key = '';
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
