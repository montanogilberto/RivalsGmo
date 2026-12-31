import { CODE_ALPHABET, TEAM_SIZES, isRoomCode, isTeamSize, type TeamSize } from '@asalto/shared';
import { Store } from './store';

export interface Known { code: string; size: TeamSize }
/** `own`: the room this device opens, always with the same code, so its QR is scanned once. `last`: the last private room it was in, own or not. */
export interface Rooms { own: Known; last: Known | null }
const KEY = 'asalto.rooms';

function newCode(): string { const n = crypto.getRandomValues(new Uint32Array(6)); return Array.from(n, (v) => CODE_ALPHABET[v % CODE_ALPHABET.length]).join(''); }
const known = (raw: unknown): Known | null => { const { code, size } = (raw ?? {}) as Partial<Known>; return isRoomCode(code) ? { code, size: isTeamSize(size) ? size : TEAM_SIZES[2] } : null; };
export function readRooms(raw: string | null): Rooms {
  let o: Partial<Rooms> = {}; try { o = (JSON.parse(raw ?? '{}') ?? {}) as Partial<Rooms>; } catch { /* damaged: start again */ }
  return { own: known(o.own) ?? { code: newCode(), size: TEAM_SIZES[2] }, last: known(o.last) };
}
const load = (): string | null => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const rooms = new Store<Rooms>(readRooms(load()));
function save(next: Rooms): void { rooms.set(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private window: lasts until the page closes */ } }

export function remember(code: string, size: number): void {
  const last = known({ code, size }); if (!last) return;
  const { own } = rooms.get(); save({ own: own.code === code ? last : own, last });
}
/** Whoever has the old code can no longer come in. */
export function renew(): void { const { own, last } = rooms.get(); save({ own: { ...own, code: newCode() }, last: last?.code === own.code ? null : last }); }
export const forget = (): void => save({ ...rooms.get(), last: null });
export const knownRoom = (code: string): Known | null => { const { own, last } = rooms.get(); return own.code === code ? own : last?.code === code ? last : null; };
