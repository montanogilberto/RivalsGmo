import type { Box } from './geometry.ts';

export type Finish = 'concrete' | 'metal' | 'wood' | 'stone' | 'sand' | 'plaster';
export interface Block extends Box { finish: Finish; color: number; /** Stripe in the colour of the nearest team. */ trim?: boolean }
export interface Spawn { x: number; z: number; yaw: number }
export interface ArenaMap {
  id: MapId; name: string; blurb: string;
  /** Half size of the floor. */
  halfX: number; halfZ: number;
  floor: { finish: Finish; color: number };
  blocks: readonly Block[];
  /** By team. */
  spawns: readonly [readonly Spawn[], readonly Spawn[]];
}
export const MAP_IDS = ['astillero', 'cantera'] as const;
export type MapId = (typeof MAP_IDS)[number];
export const isMapId = (v: unknown): v is MapId => MAP_IDS.includes(v as MapId);

type Row = [x: number, z: number, w: number, d: number, h: number, finish: Finish, color: number, y?: number, trim?: boolean];
const block = ([x, z, w, d, h, finish, color, y = 0, trim = false]: Row): Block => ({ x, y, z, w, h, d, finish, color, trim });

/** Turns half a map around its centre, so neither team ever has the better side. */
function twofold(half: Row[], centre: Row[]): Block[] {
  return [...centre.map(block), ...half.flatMap((r) => { const b = block(r); return [b, { ...b, x: -b.x, z: -b.z }]; })];
}
function walls(hx: number, hz: number, h: number, finish: Finish, color: number): Block[] {
  const t = 1;
  return [
    { x: 0, z: -hz - t / 2, w: hx * 2 + t * 2, d: t }, { x: 0, z: hz + t / 2, w: hx * 2 + t * 2, d: t },
    { x: -hx - t / 2, z: 0, w: t, d: hz * 2 }, { x: hx + t / 2, z: 0, w: t, d: hz * 2 },
  ].map((b) => ({ ...b, y: 0, h, finish, color }));
}
/** Team 0 starts at -X looking to +X. */
function spawns(x: number, zs: readonly number[]): ArenaMap['spawns'] {
  return [zs.map((z) => ({ x: -x, z, yaw: -Math.PI / 2 })), zs.map((z) => ({ x, z: -z, yaw: Math.PI / 2 }))];
}

const RUST = 0x9c4a2f; const TEAL = 0x2c6e78; const CREAM = 0xd9c9a3; const GREY = 0x8b8f92; const STEEL = 0x5a646c; const PLANK = 0xa9814f;
const astillero: ArenaMap = {
  id: 'astillero', name: 'Astillero', blurb: 'Muelle industrial: contenedores, una pasarela alta y dos callejones.',
  halfX: 24, halfZ: 15, floor: { finish: 'concrete', color: 0x8d9391 },
  blocks: [...walls(24, 15, 5, 'concrete', 0x7b8587), ...twofold([
    // Cover in front of each spawn.
    [-18.5, 0, 1, 8, 2.6, 'concrete', GREY, 0, true],
    [-18.5, -10, 1, 4, 2.6, 'concrete', GREY, 0, true], [-18.5, 10, 1, 4, 2.6, 'concrete', GREY, 0, true],
    // North lane: containers.
    [-10, -11.2, 7, 2.6, 2.7, 'metal', RUST], [-3.2, -9.4, 2.6, 6, 2.7, 'metal', TEAL],
    [-11.5, -6.4, 1.4, 1.4, 1.4, 'wood', PLANK], [-13, -7.6, 1.2, 1.2, 1, 'wood', PLANK],
    // South lane: low cover.
    [-12, 6.5, 5, 1, 1.15, 'concrete', CREAM], [-8.5, 10.8, 1.6, 1.6, 1.6, 'wood', PLANK], [-6.8, 11.3, 1.2, 1.2, 0.8, 'wood', PLANK],
    [-13.6, 12.6, 2.6, 2.6, 2.7, 'metal', TEAL],
    // Stairs up to the walkway.
    [-9.7, 0, 0.8, 3, 0.45, 'metal', STEEL], [-8.9, 0, 0.8, 3, 0.9, 'metal', STEEL], [-8.1, 0, 0.8, 3, 1.35, 'metal', STEEL], [-7.3, 0, 0.8, 3, 1.8, 'metal', STEEL], [-6.5, 0, 0.8, 3, 2.25, 'metal', STEEL],
    [-5, 0, 2.2, 3.4, 2.6, 'concrete', GREY, 0, true],
    // Rails: something to hide behind up there.
    [-1.9, 1.6, 4, 0.18, 0.95, 'metal', STEEL, 2.6],
  ], [[0, 0, 7.8, 3.4, 0.25, 'metal', STEEL, 2.35]])],
  spawns: spawns(22, [0, -3, 3, -6.5, 6.5]),
};

const SAND = 0xd8b27a; const ADOBE = 0xc8744a; const PALE = 0xe6d2ab; const ROSE = 0xb8566a; const BLUE = 0x3a6ea5;
const cantera: ArenaMap = {
  id: 'cantera', name: 'Cantera', blurb: 'Pueblo minero en el desierto: arcos, plaza central y líneas largas.',
  halfX: 22, halfZ: 17, floor: { finish: 'sand', color: SAND },
  blocks: [...walls(22, 17, 5.5, 'stone', 0xc79a68), ...twofold([
    // House that shelters each spawn.
    [-16.5, -4, 1, 8, 3.4, 'plaster', ADOBE, 0, true], [-16.5, 7, 1, 7, 3.4, 'plaster', PALE, 0, true],
    // Closes the view through the gap between both.
    [-13.6, 1.6, 0.8, 4.4, 2.4, 'plaster', ROSE],
    // Long street along one side.
    [-9, -12.4, 5, 2, 3, 'plaster', BLUE], [-1.6, -13.6, 1.2, 4, 1.2, 'stone', PALE], [-13.2, -14.4, 1.5, 1.5, 1.3, 'wood', PLANK],
    // Arch on the way to the square: two posts and a lintel.
    [-9.5, -6.6, 1.2, 1.4, 3, 'stone', PALE], [-9.5, -1.6, 1.2, 1.4, 3, 'stone', PALE], [-9.5, -4.1, 1.2, 6.4, 0.9, 'stone', PALE, 3],
    [-10.4, 4.6, 3, 1, 1.2, 'stone', PALE], [-7.6, 7.4, 2.4, 2.4, 2.8, 'plaster', ROSE], [-5.6, 12.6, 1.4, 1.4, 1.4, 'wood', PLANK], [-6.8, 13.4, 1.1, 1.1, 0.8, 'wood', PLANK],
    [-3.6, -6.4, 3, 1, 1.15, 'stone', PALE],
    // Steps around the monument.
    [-4.1, 0, 0.8, 5, 0.45, 'stone', PALE], [-3.3, 0, 0.8, 5, 0.9, 'stone', PALE],
  ], [[0, 0, 5.8, 5, 1.3, 'stone', PALE], [0, 0, 1.6, 1.6, 2.6, 'stone', ADOBE, 1.3, true]])],
  spawns: spawns(20, [0, -3, 3, -6.5, 6.5]),
};
export const MAPS: Readonly<Record<MapId, ArenaMap>> = { astillero, cantera };
