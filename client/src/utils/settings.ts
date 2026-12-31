import { CHARACTER_IDS, DEFAULT_LOADOUT, isCharacter, loadoutOf, type CharacterId, type Loadout } from '@asalto/shared';
import { isTouch } from './device';
import { Store } from './store';

export type Quality = 'baja' | 'media' | 'alta';
export interface Settings { name: string; character: CharacterId; sensitivity: number; fov: number; volume: number; quality: Quality; loadout: Loadout }
const KEY = 'asalto.settings';
/** New players start with any of them, so that they do not all look the same. */
const anyCharacter = CHARACTER_IDS[Math.floor(Math.random() * CHARACTER_IDS.length)]!;
const BASE: Settings = { name: '', character: anyCharacter, sensitivity: 1, fov: 80, volume: 0.7, quality: isTouch() ? 'baja' : 'alta', loadout: DEFAULT_LOADOUT };
const num = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);

function read(): Settings {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    return { name: typeof o.name === 'string' ? o.name.slice(0, 14) : '', character: isCharacter(o.character) ? o.character : anyCharacter, sensitivity: num(o.sensitivity, 0.1, 4, 1), fov: num(o.fov, 60, 105, 80), volume: num(o.volume, 0, 1, 0.7), quality: o.quality === 'baja' || o.quality === 'media' || o.quality === 'alta' ? o.quality : BASE.quality, loadout: loadoutOf(o.loadout) };
  } catch { return BASE; }
}
export const settings = new Store<Settings>(read());
export function change(patch: Partial<Settings>): void {
  settings.set({ ...settings.get(), ...patch });
  try { localStorage.setItem(KEY, JSON.stringify(settings.get())); } catch { /* private window: lasts until the page closes */ }
}
// Keeps the character given by chance: the next visit must show the same one.
change({});
