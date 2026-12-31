import { Room, ServerError, type Client } from '@colyseus/core';
import { CODE_ALPHABET, CODE_IN_USE, DuelState, BOT_SIZES, MAP_IDS, PUBLIC_SIZE, TICK_RATE, allowsBots, characterOf, isBotLevel, isMapId, isRoomCode, isTeamSize, type Fx, type JoinOptions } from '@asalto/shared';
import { Match } from './Match.ts';

const TICK_MS = 1000 / TICK_RATE;
/** After a server hitch, simulate at most this much; the rest is dropped. */
const MAX_CATCHUP_TICKS = 5;
const RECONNECT_SECONDS = 20;

export function cleanName(raw: unknown): string {
  return (typeof raw === 'string' ? raw.normalize('NFC').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 14) : '') || 'Jugador';
}

/** Connects people to a Match: owns seats, reconnections and the clock. The rules live in Match. */
export class DuelRoom extends Room<{ state: DuelState }> {
  static maxRooms = 60;
  private static open = 0;
  /** Codes of the rooms that are open: two rooms never share one. */
  private static readonly codes = new Set<string>();
  /** People inside a room right now, for the counter in the menu. */
  static people = 0;

  override maxMessagesPerSecond = 90;
  override patchRate = null;
  override state = new DuelState();
  match!: Match;
  private kind: JoinOptions['kind'] = 'quick';
  private fx: Fx[] = [];
  private counted = false;
  private since = 0;
  private closed = false;

  override onCreate(options: Partial<JoinOptions> = {}): void {
    if (DuelRoom.open >= DuelRoom.maxRooms) throw new ServerError(4503, 'SERVER_BUSY');
    this.kind = options.kind === 'private' || options.kind === 'bots' ? options.kind : 'quick';
    const known = this.kind === 'private' && isRoomCode(options.code) ? options.code : '';
    if (DuelRoom.codes.has(known)) throw new ServerError(CODE_IN_USE, 'CODE_IN_USE');
    DuelRoom.open++; this.counted = true; this.state.kind = this.kind;
    const asked = isTeamSize(options.size) ? options.size : 1;
    const size = this.kind === 'quick' ? PUBLIC_SIZE : this.kind === 'private' || allowsBots(asked) ? asked : BOT_SIZES[0]!;
    this.state.size = size;
    this.maxClients = this.kind === 'bots' ? 1 : size * 2;
    // A public game has a code too, so that friends can be invited into this same one.
    if (this.kind !== 'bots') { const code = known || DuelRoom.newCode(); DuelRoom.codes.add(code); this.roomId = code; this.state.code = code; }
    if (this.kind !== 'quick') void this.setPrivate(true);
    const map = isMapId(options.map) ? options.map : MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)]!;
    this.match = new Match(this.state, map, isBotLevel(options.level) ? options.level : 'normal', (fx) => this.fx.push(fx));

    this.onMessage('in', (client, raw) => this.match.push(client.sessionId, raw));
    this.onMessage('loadout', (client, raw) => this.match.wish(client.sessionId, raw));
    this.onMessage('character', (client, raw: unknown) => { const f = this.state.fighters.get(client.sessionId); if (f && this.state.phase === 'waiting') f.character = characterOf(raw); });
    this.onMessage('ready', (client) => this.match.ready(client.sessionId));
    this.onMessage('start', (client) => { if (this.state.fighters.get(client.sessionId)?.host && this.state.phase === 'waiting' && (allowsBots(size) || this.match.full)) this.match.begin(); });
    this.onMessage('*', () => { /* unknown messages are ignored */ });

    // Same clock as Super GMO: an accumulator of its own, because broadcastPatch() also advances `room.clock`.
    let last = performance.now(); let pending = 0;
    this.setTimestep(() => {
      const now = performance.now();
      pending = Math.min(pending + now - last, MAX_CATCHUP_TICKS * TICK_MS); last = now;
      while (pending >= TICK_MS) { pending -= TICK_MS; this.step(); }
    }, TICK_MS / 2);
  }

  private static newCode(): string {
    for (;;) { const code = Array.from({ length: 6 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join(''); if (!DuelRoom.codes.has(code)) return code; }
  }

  private step(): void {
    this.match.step();
    const s = this.state;
    if (s.phase === 'results') {
      const people = this.match.list().filter(([, f]) => !f.bot);
      if (people.length > 0 && people.every(([, f]) => f.ready)) this.match.begin();
      // Friends stay together: their room goes back to waiting instead of closing.
      else if (s.tick >= s.until && this.kind === 'private') this.match.regroup();
      else if (s.tick >= s.until && s.tick !== this.since) { this.since = s.tick; void this.disconnect(); }
    }
    // Nobody walks into a finished match; a rematch opens the door again as soon as there is room.
    if (s.phase === 'results' && !this.closed) { this.closed = true; void this.lock(); }
    else if (s.phase !== 'results' && this.closed && !this.hasReachedMaxClients()) { this.closed = false; void this.unlock(); }
    this.broadcastPatch();
    if (this.fx.length) { this.broadcast('fx', this.fx); this.fx = []; }
  }

  override onJoin(client: Client, options: Partial<JoinOptions> = {}): void {
    const { phase } = this.state; const name = cleanName(options.name);
    const f = phase === 'results' ? null : phase !== 'waiting' ? this.match.replaceBot(client.sessionId, name, options) : this.match.full ? null : this.match.add(client.sessionId, name, options);
    if (!f) throw new ServerError(4409, 'ROOM_FULL');
    f.character = characterOf(options.character); f.host = this.match.humans === 1; DuelRoom.people++;
    // Only a private room waits for its people; anywhere else bots start at once and give up their places as people come in.
    if (phase === 'waiting' && this.kind !== 'private') this.match.begin();
  }
  /** Unexpected cut: the seat waits, and the body stands where it was. */
  override async onDrop(client: Client): Promise<void> {
    const f = this.state.fighters.get(client.sessionId); if (!f) return;
    f.connected = false;
    try { await this.allowReconnection(client, RECONNECT_SECONDS); } catch { /* window closed: onLeave runs next */ }
  }
  override onReconnect(client: Client): void { const f = this.state.fighters.get(client.sessionId); if (f) f.connected = true; }
  override onLeave(client: Client): void {
    const left = this.state.fighters.get(client.sessionId); if (!left) return;
    const wasHost = left.host; DuelRoom.people--;
    this.match.remove(client.sessionId);
    const next = this.match.list().find(([, f]) => !f.bot)?.[1];
    if (wasHost && next) next.host = true;
  }
  override onDispose(): void { if (!this.counted) return; DuelRoom.open--; DuelRoom.codes.delete(this.state.code); }
}
