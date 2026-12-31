import { ticks } from './config.ts';

export type Slot = 0 | 1 | 2 | 3;
/** Primary, secondary, melee, utility. */
export const SLOTS = ['primary', 'secondary', 'melee', 'utility'] as const;

export interface Weapon {
  id: string; name: string; blurb: string; slot: Slot;
  fire: 'auto' | 'semi';
  damage: number; head: number;
  /** Shots fired at once. */
  pellets: number;
  /** Ticks between shots, to reload and to draw. */
  cooldown: number; reload: number; draw: number;
  magazine: number; reserve: number;
  /** Full damage up to `near` metres, `minimum` of it from `far` on; nothing beyond `range`. */
  near: number; far: number; minimum: number; range: number;
  /** Radians: standing still, added at full speed or in the air, and aiming down the sights. */
  spread: number; moveSpread: number; aimSpread: number;
  /** View kick per shot, in radians. */
  kick: number; sway: number;
  /** Zoom of the sights: 1 = none. */
  zoom: number;
}

/** One table drives every weapon: a new one is a new row, plus its model. */
export const WEAPONS = {
  cenzontle: { id: 'cenzontle', name: 'Cenzontle', blurb: 'Fusil automático. Rinde a cualquier distancia.', slot: 0, fire: 'auto', damage: 20, head: 1.6, pellets: 1, cooldown: 3, reload: ticks(2), draw: ticks(0.45), magazine: 30, reserve: 120, near: 22, far: 45, minimum: 0.65, range: 120, spread: 0.014, moveSpread: 0.026, aimSpread: 0.004, kick: 0.0085, sway: 0.0045, zoom: 1.35 },
  mapache: { id: 'mapache', name: 'Mapache', blurb: 'Escopeta de corredera. Letal a quemarropa.', slot: 0, fire: 'semi', damage: 12, head: 1.25, pellets: 9, cooldown: ticks(0.85), reload: ticks(2.4), draw: ticks(0.5), magazine: 6, reserve: 30, near: 6, far: 18, minimum: 0.2, range: 40, spread: 0.055, moveSpread: 0.012, aimSpread: 0.042, kick: 0.045, sway: 0.012, zoom: 1.15 },
  tecolote: { id: 'tecolote', name: 'Tecolote', blurb: 'Rifle de cerrojo con mira. Un tiro a la cabeza basta.', slot: 0, fire: 'semi', damage: 75, head: 2, pellets: 1, cooldown: ticks(1.2), reload: ticks(2.6), draw: ticks(0.6), magazine: 5, reserve: 25, near: 200, far: 201, minimum: 1, range: 200, spread: 0.05, moveSpread: 0.05, aimSpread: 0.0005, kick: 0.05, sway: 0.01, zoom: 3.6 },
  colibri: { id: 'colibri', name: 'Colibrí', blurb: 'Pistola ligera, tan rápida como tu dedo.', slot: 1, fire: 'semi', damage: 26, head: 1.6, pellets: 1, cooldown: 4, reload: ticks(1.3), draw: ticks(0.25), magazine: 12, reserve: 48, near: 14, far: 35, minimum: 0.5, range: 90, spread: 0.01, moveSpread: 0.018, aimSpread: 0.004, kick: 0.014, sway: 0.005, zoom: 1.2 },
  abejorro: { id: 'abejorro', name: 'Abejorro', blurb: 'Subfusil de bolsillo. Mucho plomo, poca puntería.', slot: 1, fire: 'auto', damage: 13, head: 1.4, pellets: 1, cooldown: 2, reload: ticks(1.6), draw: ticks(0.3), magazine: 22, reserve: 88, near: 9, far: 24, minimum: 0.4, range: 70, spread: 0.03, moveSpread: 0.022, aimSpread: 0.018, kick: 0.007, sway: 0.006, zoom: 1.15 },
  obsidiana: { id: 'obsidiana', name: 'Obsidiana', blurb: 'Hoja de vidrio volcánico. Dos tajos y listo.', slot: 2, fire: 'auto', damage: 55, head: 1, pellets: 1, cooldown: ticks(0.55), reload: 0, draw: ticks(0.2), magazine: 0, reserve: 0, near: 9, far: 10, minimum: 1, range: 2.5, spread: 0, moveSpread: 0, aimSpread: 0, kick: 0.012, sway: 0.02, zoom: 1 },
  pinata: { id: 'pinata', name: 'Piñata', blurb: 'Granada que rebota y estalla en confeti ardiente.', slot: 3, fire: 'semi', damage: 95, head: 1, pellets: 1, cooldown: ticks(0.8), reload: 0, draw: ticks(0.3), magazine: 1, reserve: 0, near: 0, far: 0, minimum: 1, range: 0, spread: 0, moveSpread: 0, aimSpread: 0, kick: 0.01, sway: 0, zoom: 1 },
} as const satisfies Record<string, Weapon>;
export type WeaponId = keyof typeof WEAPONS;

export const PRIMARIES = ['cenzontle', 'mapache', 'tecolote'] as const satisfies readonly WeaponId[];
export const SECONDARIES = ['colibri', 'abejorro'] as const satisfies readonly WeaponId[];
export const MELEE: WeaponId = 'obsidiana';
export const UTILITY: WeaponId = 'pinata';

export const PINATA = { fuse: ticks(1.7), speed: 15, lift: 3, radius: 5.5, size: 0.16, bounce: 0.45, minimum: 0.2, selfDamage: 0.5 } as const;

export interface Loadout { primary: WeaponId; secondary: WeaponId }
export const DEFAULT_LOADOUT: Loadout = { primary: 'cenzontle', secondary: 'colibri' };
/** Untrusted data in, a valid loadout out. */
export function loadoutOf(raw: unknown): Loadout {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    primary: (PRIMARIES as readonly unknown[]).includes(o.primary) ? o.primary as WeaponId : DEFAULT_LOADOUT.primary,
    secondary: (SECONDARIES as readonly unknown[]).includes(o.secondary) ? o.secondary as WeaponId : DEFAULT_LOADOUT.secondary,
  };
}
export function weaponIn(l: { primary: string; secondary: string }, slot: number): Weapon {
  return WEAPONS[(slot === 0 ? l.primary : slot === 1 ? l.secondary : slot === 2 ? MELEE : UTILITY) as WeaponId] ?? WEAPONS.cenzontle;
}

export function damageAt(w: Weapon, distance: number): number {
  if (distance > w.range) return 0;
  const k = Math.min(1, Math.max(0, (distance - w.near) / Math.max(0.001, w.far - w.near)));
  return w.damage * (1 - k * (1 - w.minimum));
}
