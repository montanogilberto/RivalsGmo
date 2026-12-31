import type { KitKind } from './config.ts';
import type { Box } from './geometry.ts';

export type Finish = 'concrete' | 'metal' | 'wood' | 'stone' | 'sand' | 'plaster' | 'dirt' | 'grass' | 'bark' | 'snow' | 'ice' | 'asphalt' | 'coral' | 'flesh' | 'lava' | 'glow';
export interface Block extends Box { finish: Finish; color: number; /** Stripe in the colour of the nearest team. */ trim?: boolean; /** Stops everything but is not drawn: what keeps people inside above a low wall. */ hidden?: boolean; /** Drawn as this instead of a box. Its solid part is still the box. */ look?: Look }
export type Look = 'rock' | 'trunk' | 'log';
export interface Spawn { x: number; z: number; yaw: number }
export interface KitSpot { kind: KitKind; x: number; z: number }
export interface ArenaMap {
  id: MapId; name: string; blurb: string;
  /** Half size of the floor. */
  halfX: number; halfZ: number;
  /** No walls to be seen: the place goes on past its limits, which are invisible. */
  open?: boolean;
  floor: { finish: Finish; color: number };
  blocks: readonly Block[];
  /** By team. */
  spawns: readonly [readonly Spawn[], readonly Spawn[]];
  /** On the floor; eight at most, because the state keeps one bit for each. */
  kits: readonly KitSpot[];
}
export const MAP_IDS = ['astillero', 'cantera', 'selva', 'playa', 'ciudad', 'desierto', 'nieve', 'volcan', 'fabrica', 'oceano', 'alien', 'espacio'] as const;
export type MapId = (typeof MAP_IDS)[number];
export const isMapId = (v: unknown): v is MapId => MAP_IDS.includes(v as MapId);

type Row = [x: number, z: number, w: number, d: number, h: number, finish: Finish, color: number, y?: number, trim?: boolean, look?: Look];
const block = ([x, z, w, d, h, finish, color, y = 0, trim = false, look]: Row): Block => ({ x, y, z, w, h, d, finish, color, trim, ...(look ? { look } : {}) });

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

/** One of each pair for either side, turned around the centre like everything else. */
const kits = (half: readonly KitSpot[]): KitSpot[] => half.flatMap((k) => [k, { ...k, x: -k.x, z: -k.z }]);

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
  // The kits lie halfway between both teams; each side has a sphere nearer to it.
  kits: kits([{ kind: 'medkit', x: 1.5, z: -11 }, { kind: 'sphere', x: -6.5, z: -4.5 }]),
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
  kits: kits([{ kind: 'medkit', x: 2, z: -11 }, { kind: 'sphere', x: -6.8, z: -3.5 }]),
};

// The ten worlds of Super GMO as arenas. There they were long paths for two against the machine: the places are the same, the plans are new.

/** Low enough to see the world outside; nobody gets over it. */
function fence(hx: number, hz: number, finish: Finish, color: number, h = 3.2): Block[] {
  return [...walls(hx, hz, h, finish, color), ...walls(hx, hz, 4, finish, color).map((b) => ({ ...b, y: h, hidden: true }))];
}
/** What shelters a team while it starts: three walls and two ways out. */
const shelter = (x: number, finish: Finish, color: number, h = 2.6): Row[] => [[x, 0, 1, 8, h, finish, color, 0, true], [x, -10, 1, 4, h, finish, color, 0, true], [x, 10, 1, 4, h, finish, color, 0, true]];
const STARTS = [0, -3, 3, -6.5, 6.5] as const;

/** The limits of an open place: they stop everything and nobody sees them. */
const limits = (hx: number, hz: number): Block[] => walls(hx, hz, 12, 'stone', 0).map((b) => ({ ...b, hidden: true }));

const MOSSY = 0x8d958c; const BARK = 0x6b4a2f; const TEMPLE_STONE = 0xa0a698;
const tree = (x: number, z: number, w = 1.1): Row => [x, z, w, w, 7.5, 'bark', BARK, 0, false, 'trunk'];
const rock = (x: number, z: number, w: number, d: number, h: number): Row => [x, z, w, d, h, 'stone', 0x7f887c, 0, false, 'rock'];
const log = (x: number, z: number, w: number, d: number): Row => [x, z, w, d, 1.1, 'bark', 0x7a5636, 0, false, 'log'];
const selva: ArenaMap = {
  id: 'selva', name: 'Selva', blurb: 'Selva abierta: un templo en ruinas entre árboles, rocas y troncos caídos.',
  halfX: 38, halfZ: 25, open: true, floor: { finish: 'grass', color: 0x4c7a36 },
  blocks: [...limits(38, 25), ...twofold([
    // Where a team starts: the forest opens in front of it, and rocks and trunks break the view of the other side.
    rock(-28.5, -4.8, 2.6, 2.2, 2.2), rock(-27.6, 4.9, 2.2, 2.8, 2), tree(-29.6, 10.4), tree(-30.4, -11.2, 1.3), tree(-25.4, 0.4, 1.2),
    log(-24, -9.6, 1.1, 5.4), log(-23.4, 9.8, 5.2, 1.1),
    // North side: rocks to go around, and the medkit.
    rock(-20.6, -15.6, 3.6, 2.8, 2.6), tree(-15.6, -20.4), tree(-24.6, -20.2, 1.2), rock(-12.4, -17.2, 2, 1.8, 1.2), tree(-9.6, -13.6, 1.2), log(-5.8, -18.6, 5.4, 1.1), rock(-1.8, -22, 2.4, 2, 2.2),
    // South side: longer views between trees.
    tree(-17.8, 15.2, 1.2), rock(-22.6, 20.4, 3, 2.2, 1.3), tree(-12.2, 21.6), rock(-9.8, 15.2, 3.2, 2.4, 2.4), tree(-4.4, 20.2, 1.2), log(-15.2, 18.6, 1.1, 4.6),
    // What is left of the walls of the temple.
    [-16.8, -4.4, 1, 6, 2.5, 'stone', MOSSY, 0, true], [-16.8, 4.6, 1, 4.6, 2.5, 'stone', MOSSY, 0, true], [-13.6, 9.2, 4.6, 1, 1.3, 'stone', MOSSY], [-10.8, -8.6, 4.4, 1, 2.5, 'stone', MOSSY], [-7.4, 9.4, 1, 3.4, 2.5, 'stone', MOSSY],
    rock(-19.8, 0.2, 1.6, 1.8, 1.2), tree(-12.6, 2.6), [-10.4, -2.6, 1.4, 3, 1.2, 'stone', MOSSY], [-20.6, -9.8, 1.5, 1.5, 1.4, 'wood', PLANK],
    // Steps and columns of the temple.
    [-6.6, 0, 0.8, 5, 0.45, 'stone', TEMPLE_STONE], [-5.8, 0, 0.8, 5, 0.9, 'stone', TEMPLE_STONE], [-4.5, 3.4, 1, 1, 3.2, 'stone', TEMPLE_STONE, 1.3], [-4.5, -3.4, 1, 1, 1.3, 'stone', TEMPLE_STONE, 1.3], [0, 3.4, 1, 1, 2.2, 'stone', TEMPLE_STONE, 1.3],
  ], [[0, 0, 10.8, 8.4, 1.3, 'stone', 0x9aa196], [0, 0, 2, 2.6, 2.4, 'stone', MOSSY, 1.3, true]])],
  spawns: spawns(34.5, STARTS),
  kits: kits([{ kind: 'medkit', x: -1, z: -13 }, { kind: 'sphere', x: -14.2, z: -6 }]),
};

const HULL = 0x8a5a34; const BAGS = 0xb7a27a;
const playa: ArenaMap = {
  id: 'playa', name: 'Playa', blurb: 'Un barco varado parte la costa en dos: palmeras, sacos de arena y cabañas.',
  halfX: 24, halfZ: 15, floor: { finish: 'sand', color: 0xd2b27a },
  // Towards the sea and the dunes there is only a low rail to look over. What stops people and shots is as high as on the other sides.
  blocks: [...fence(24, 15, 'wood', 0x9a7a55, 2.4).flatMap((b): Block[] => (Math.abs(b.z) < 15 || b.hidden ? [b] : [{ ...b, h: 1 }, { ...b, y: 1, h: b.h - 1, hidden: true }])), ...twofold([
    ...shelter(-18.5, 'wood', 0xa07a50),
    // Huts.
    [-10.6, -10, 4.4, 3.6, 2.8, 'wood', 0xa8845a], [-6.2, 11.2, 3.6, 3.6, 2.8, 'wood', 0xa8845a],
    // Sandbags.
    [-13.4, -4.6, 1, 4, 1.1, 'sand', BAGS], [-11.6, 5.8, 4, 1, 1.1, 'sand', BAGS], [-4.6, -6.2, 3.4, 1, 1.1, 'sand', BAGS], [-1.6, -11.4, 1, 3.4, 1.1, 'sand', BAGS],
    // Palms and rocks.
    [-14.6, 11.6, 0.8, 0.8, 6, 'bark', 0x8a6a45], [-7.4, -6.6, 0.8, 0.8, 6, 'bark', 0x8a6a45], [-14.2, 1.6, 2, 2.4, 2.2, 'stone', 0xa39a88], [-6.6, 6, 1.4, 1.4, 1.4, 'wood', PLANK],
    // Up to the deck.
    [-6.6, 0, 0.8, 2.4, 0.45, 'wood', HULL], [-5.8, 0, 0.8, 2.4, 0.9, 'wood', HULL], [-3.4, 1.7, 3.6, 0.2, 0.7, 'wood', 0x6d4526, 1.3], [-3.4, -1.7, 3.6, 0.2, 0.7, 'wood', 0x6d4526, 1.3],
  ], [[0, 0, 10.8, 3.6, 1.3, 'wood', HULL], [0, 0, 2.8, 2.2, 2.1, 'wood', 0xd9cba8, 1.3, true]])],
  spawns: spawns(22, STARTS),
  kits: kits([{ kind: 'medkit', x: 0, z: -10 }, { kind: 'sphere', x: -11, z: -4 }]),
};

const PLASTIC = 0xc4b9ac;
/** A car: something to crouch behind, and to climb on. */
const car = (x: number, z: number, along: boolean, color: number): Row[] => along
  ? [[x, z, 4.2, 1.9, 0.85, 'metal', color], [x - 0.2, z, 2.2, 1.7, 0.6, 'metal', 0x2c3038, 0.85]] : [[x, z, 1.9, 4.2, 0.85, 'metal', color], [x, z - 0.2, 1.7, 2.2, 0.6, 'metal', 0x2c3038, 0.85]];
const ciudad: ArenaMap = {
  id: 'ciudad', name: 'Ciudad', blurb: 'Avenida tomada: autos, barricadas y un autobús atravesado.',
  halfX: 25, halfZ: 15, floor: { finish: 'asphalt', color: 0x6f6d73 },
  blocks: [...fence(25, 15, 'concrete', 0x9c948e), ...twofold([
    ...shelter(-19.5, 'concrete', PLASTIC),
    // Corner shops.
    [-11.4, -11.4, 6, 4.4, 4.6, 'concrete', 0xa86a50], [-9.6, 11.8, 7, 3.4, 4.6, 'concrete', 0x7c8a94],
    ...car(-13, -4.6, true, 0x9c3a2f), ...car(-8.6, 5.4, false, 0x3a6ea5), ...car(-4.8, -11.6, false, 0xb98a2e),
    // Barriers.
    [-15.2, 4.8, 1, 4, 1.1, 'concrete', 0xb4b0a8], [-6.4, -4.8, 3.6, 0.8, 1.1, 'concrete', 0xb4b0a8], [-6.4, 0.6, 0.9, 3.2, 1.1, 'concrete', 0xb4b0a8], [-3.4, 9, 2.8, 0.8, 1.1, 'concrete', 0xb4b0a8],
    [-15.4, -11.6, 1.4, 1.4, 1.4, 'wood', PLANK], [-3.6, 13, 1.4, 1.4, 1.4, 'wood', PLANK],
  ], [[0, 0, 2.8, 14, 3, 'metal', 0xc65a2e, 0, true]])],
  spawns: spawns(23, STARTS),
  kits: kits([{ kind: 'medkit', x: -0.5, z: -10 }, { kind: 'sphere', x: -11, z: -2.5 }]),
};

const CANYON = 0xc8885a; const TEMPLE = 0xe0bc86;
const desierto: ArenaMap = {
  id: 'desierto', name: 'Desierto', blurb: 'Un arco de piedra al centro y líneas largas entre peñascos.',
  halfX: 25, halfZ: 17, floor: { finish: 'sand', color: 0xd6a869 },
  blocks: [...fence(25, 17, 'stone', 0xc79a68), ...twofold([
    ...shelter(-19.5, 'stone', TEMPLE), [-16, -5.8, 0.8, 3.6, 2.4, 'stone', TEMPLE], [-16, 5.8, 0.8, 3.6, 2.4, 'stone', TEMPLE],
    // Crags.
    [-12, -10.4, 3.4, 3, 4, 'stone', CANYON], [-10.6, -11.6, 3, 2, 2.6, 'stone', 0xb87848], [-7.4, 8.6, 3, 3.6, 4, 'stone', CANYON], [-9, 7.4, 1.6, 2, 2, 'stone', 0xb87848], [-3, -13.6, 2, 2.4, 1.3, 'stone', CANYON],
    // Fallen blocks of the temple.
    [-12, 0, 1.4, 4, 1.2, 'stone', TEMPLE], [-7.6, -4.4, 3.2, 1.2, 1.2, 'stone', TEMPLE], [-13.4, 12.6, 3, 1.2, 1.2, 'stone', TEMPLE], [-4, 13.4, 1.4, 1.4, 1.4, 'wood', PLANK],
    // The arch.
    [-3.6, 0, 1.6, 2.6, 3.2, 'stone', CANYON], [-5.2, 0, 1.6, 2, 1.2, 'stone', 0xb87848],
  ], [[0, 0, 8.8, 2.6, 1.1, 'stone', CANYON, 3.2], [0, 0, 2.4, 1, 1.1, 'stone', TEMPLE, 0, true]])],
  spawns: spawns(23, STARTS),
  kits: kits([{ kind: 'medkit', x: 0.5, z: -10 }, { kind: 'sphere', x: -11, z: -4 }]),
};

const ICE = 0xa9d8ee; const ORANGE = 0xc86a2c;
const nieve: ArenaMap = {
  id: 'nieve', name: 'Nieve', blurb: 'Estación polar: módulos naranjas, bloques de hielo y ventisca.',
  halfX: 23, halfZ: 16, floor: { finish: 'snow', color: 0xdce8f4 },
  blocks: [...fence(23, 16, 'ice', 0x9cc6e2, 2.8), ...twofold([
    ...shelter(-17.5, 'ice', ICE),
    // Modules of the station.
    [-9.8, -9.6, 6, 2.8, 2.7, 'metal', ORANGE], [-3.4, 9.2, 2.8, 6, 2.7, 'metal', 0x5a7088],
    // Ice.
    [-13, -3.4, 1.6, 2.2, 2.2, 'ice', ICE], [-12.4, 6.8, 2.6, 1.4, 1.2, 'ice', ICE], [-8, 4.6, 1.4, 3, 2.2, 'ice', ICE], [-4.8, -5.4, 3.4, 1, 1.15, 'snow', 0xf0f7fd], [-9, 12.6, 3, 1, 1.15, 'snow', 0xf0f7fd], [-13.6, -12.6, 1.4, 1.4, 1.4, 'wood', 0x8a6a48],
    [-7.6, 0, 1, 3, 1.15, 'snow', 0xf0f7fd], [-1.4, -12.8, 1.4, 1.4, 1.4, 'wood', 0x8a6a48],
    // Steps to the roof of the lab.
    [-4.4, 0, 0.8, 3, 0.45, 'metal', STEEL], [-3.6, 0, 0.8, 3, 0.9, 'metal', STEEL],
  ], [[0, 0, 6.4, 5, 1.3, 'metal', 0x8d99a3], [0, 0, 1.2, 3.4, 2.1, 'metal', ORANGE, 1.3, true]])],
  spawns: spawns(21, STARTS),
  kits: kits([{ kind: 'medkit', x: 1, z: -9 }, { kind: 'sphere', x: -8, z: -4 }]),
};

const BASALT = 0x5a4d52; const MAGMA = 0xff5a12;
const volcan: ArenaMap = {
  id: 'volcan', name: 'Volcán', blurb: 'Columnas de basalto rodeadas de lava: arena corta y de cerca.',
  halfX: 21, halfZ: 15, floor: { finish: 'dirt', color: 0x5c4c48 },
  blocks: [...fence(21, 15, 'stone', 0x4a3e42, 2.6), ...twofold([
    ...shelter(-15.5, 'stone', 0x6a5a5e),
    // Columns, in steps.
    [-9.6, -8.6, 2, 2, 4.4, 'stone', BASALT], [-8, -9.8, 1.6, 1.8, 2.8, 'stone', BASALT], [-11, -9.8, 1.4, 1.6, 1.3, 'stone', BASALT], [-7.6, 7.4, 2, 2.4, 4.4, 'stone', BASALT], [-9.2, 8.4, 1.4, 1.6, 2.2, 'stone', BASALT],
    [-11.4, 1.2, 1.2, 3.4, 1.2, 'stone', BASALT], [-4.2, -5.6, 3.4, 1.1, 1.2, 'stone', BASALT], [-2.6, 11.2, 1.2, 3.6, 2.4, 'stone', BASALT], [-11.8, 11.8, 3, 1.1, 1.2, 'stone', BASALT],
    // Rocks still burning inside.
    [-5.6, -12, 1.3, 1.3, 1.1, 'glow', MAGMA], [-12.2, -4.6, 1, 1, 0.9, 'glow', MAGMA],
    [-5.2, 0, 0.8, 4, 0.45, 'stone', 0x6a5a5e], [-4.4, 0, 0.8, 4, 0.9, 'stone', 0x6a5a5e], [-2.8, 2.2, 1, 1, 2, 'stone', BASALT, 1.3],
  ], [[0, 0, 8, 5.6, 1.3, 'stone', 0x6a5a5e], [0, 0, 1.5, 1.5, 1.7, 'glow', MAGMA, 1.3]])],
  spawns: spawns(19, STARTS),
  kits: kits([{ kind: 'medkit', x: -0.5, z: -10 }, { kind: 'sphere', x: -7, z: -4 }]),
};

const MACHINE = 0x55708a; const YELLOW = 0xd8a020;
const fabrica: ArenaMap = {
  id: 'fabrica', name: 'Fábrica', blurb: 'Turno de noche: bandas, máquinas y una pasarela que cruza la nave.',
  halfX: 24, halfZ: 15, floor: { finish: 'concrete', color: 0x6b747d },
  blocks: [...walls(24, 15, 5, 'concrete', 0x565c62), ...twofold([
    ...shelter(-18.5, 'concrete', 0x7b858f),
    // Conveyor belts and what they carry.
    [-10.4, -5.4, 8, 1.4, 1.1, 'metal', 0x3c444c], [-12.4, -5.4, 1, 1, 0.8, 'wood', PLANK, 1.1], [-8.6, -5.4, 1, 1, 0.8, 'wood', PLANK, 1.1],
    // Machines.
    [-10, -11.6, 5, 2.8, 3, 'metal', MACHINE], [-11, 5.8, 3, 3, 3, 'metal', MACHINE], [-6.4, 11.6, 4, 2.4, 2.4, 'metal', 0xa8552e], [-13.4, 12.4, 1.5, 1.5, 1.5, 'wood', PLANK],
    [-13.8, 0, 1, 3.4, 1.15, 'metal', YELLOW], [-6.8, 5.6, 1.2, 3, 1.15, 'metal', YELLOW], [-4.6, -10.6, 1.2, 1.2, 1.2, 'metal', YELLOW],
    // Stairs, legs and rails of the walkway.
    [-5.1, 0, 0.8, 2.6, 0.45, 'metal', STEEL], [-4.3, 0, 0.8, 2.6, 0.9, 'metal', STEEL], [-3.5, 0, 0.8, 2.6, 1.35, 'metal', STEEL], [-2.7, 0, 0.8, 2.6, 1.8, 'metal', STEEL], [-1.9, 0, 0.8, 2.6, 2.25, 'metal', STEEL],
    [0, -6.8, 2.6, 1.2, 2.35, 'concrete', 0x7b858f, 0, true], [-1.4, -4.2, 0.18, 5, 0.95, 'metal', YELLOW, 2.6], [-1.4, 4.2, 0.18, 5, 0.95, 'metal', YELLOW, 2.6],
  ], [[0, 0, 3, 15, 0.25, 'metal', STEEL, 2.35], [0, 0, 1.6, 3, 2.35, 'metal', MACHINE]])],
  spawns: spawns(22, STARTS),
  kits: kits([{ kind: 'medkit', x: 0, z: -10 }, { kind: 'sphere', x: -9, z: -3.5 }]),
};

const REEF = 0x5f7f86; const MARBLE = 0xd9d3b8;
const oceano: ArenaMap = {
  id: 'oceano', name: 'Océano', blurb: 'Un barco hundido entre corales y columnas, en el fondo del mar.',
  halfX: 23, halfZ: 16, floor: { finish: 'sand', color: 0xa4ac8c },
  blocks: [...fence(23, 16, 'stone', REEF, 2.6), ...twofold([
    ...shelter(-17.5, 'stone', 0x7f9a98),
    // Halves of the ship; between them there is a way through.
    [-5.2, 0, 5.6, 3.6, 2.6, 'wood', 0x5c4a34], [-9, 0, 2, 2.4, 1.6, 'wood', 0x5c4a34],
    // Coral.
    [-12.6, -6.2, 2.2, 1.8, 2.2, 'coral', 0xff6f61], [-6.6, -7.4, 3, 1, 1.15, 'coral', 0xffa24a], [-8.2, 8.2, 1.8, 3, 2.2, 'coral', 0xd65adb], [-3.6, 5.8, 2.8, 1, 1.15, 'coral', 0xf2d24a], [-13.4, 4.4, 1.2, 3, 1.15, 'coral', 0x5ad6c4],
    // Columns of a drowned temple.
    [-10.4, -11.8, 1.1, 1.1, 4.4, 'stone', MARBLE], [-6.4, -11.8, 1.1, 1.1, 3, 'stone', MARBLE], [-2.6, -11.4, 1.1, 3.4, 2.2, 'stone', MARBLE], [-12.8, 12, 3.4, 1.1, 1.2, 'stone', MARBLE], [-4.2, 12.8, 1.4, 1.4, 1.4, 'wood', 0x7a6a4c],
  ], [[0, 0, 0.7, 0.7, 6, 'wood', 0x4c3c2a, 0, true]])],
  spawns: spawns(21, STARTS),
  kits: kits([{ kind: 'medkit', x: -0.5, z: -10.5 }, { kind: 'sphere', x: -8, z: -4 }]),
};

const SHELL = 0x7a4a9c; const SPORE = 0x4af0c8;
const alien: ArenaMap = {
  id: 'alien', name: 'Planeta Alien', blurb: 'Una colmena viva en el centro y cristales que iluminan los rincones.',
  halfX: 22, halfZ: 16, floor: { finish: 'stone', color: 0x7e7690 },
  blocks: [...fence(22, 16, 'flesh', 0x5c3a7e, 2.6), ...twofold([
    ...shelter(-16.5, 'flesh', SHELL),
    [-9.4, -9.4, 3, 3, 3, 'flesh', SHELL], [-7.6, 7.6, 3, 2.6, 3, 'flesh', SHELL], [-12, 4.6, 1.4, 3, 1.2, 'flesh', 0x9a5cc0], [-5.6, -4.8, 3, 1.2, 1.2, 'flesh', 0x9a5cc0], [-11.6, -3.8, 2, 1.4, 2.2, 'stone', 0x6a5a8a],
    [-2.6, -12, 1.2, 3.4, 2.2, 'stone', 0x6a5a8a], [-12.6, 12, 3, 1.2, 1.2, 'stone', 0x6a5a8a], [-6.4, 2.6, 1.2, 2.4, 1.2, 'stone', 0x6a5a8a],
    // Crystals.
    [-13, -12.4, 1, 1, 1.8, 'glow', SPORE], [-3, 6.4, 0.9, 0.9, 1.3, 'glow', SPORE], [-10.6, 0.4, 0.8, 0.8, 1.1, 'glow', 0xb07aff],
    // Skirts of the hive.
    [-2.6, 0, 1.4, 3.4, 1.3, 'flesh', 0x9a5cc0],
  ], [[0, 0, 4, 4.4, 3.4, 'flesh', 0x5c2f7e, 0, true]])],
  spawns: spawns(20, STARTS),
  kits: kits([{ kind: 'medkit', x: 0, z: -10 }, { kind: 'sphere', x: -8, z: -4 }]),
};

const PLATE = 0x8f9cb8; const NAVY = 0x55607c; const POWER = 0x4ab8ff;
const espacio: ArenaMap = {
  id: 'espacio', name: 'Espacio', blurb: 'Muelle orbital: tres pasillos alrededor de un núcleo de energía.',
  halfX: 24, halfZ: 14, floor: { finish: 'metal', color: 0x7a86a0 },
  blocks: [...fence(24, 14, 'metal', NAVY, 1.9), ...twofold([
    ...shelter(-18.5, 'metal', PLATE),
    // Panels between the corridors.
    [-10, -4.6, 6, 0.8, 2.8, 'metal', PLATE], [-9, 4.6, 5, 0.8, 2.8, 'metal', PLATE],
    [-13.4, 1, 1, 3.2, 1.15, 'metal', NAVY], [-7.6, 0, 1, 2.6, 1.15, 'metal', NAVY],
    // Cargo.
    [-12, -10.4, 2.4, 2.4, 2.4, 'metal', 0xc8a04a], [-6, -9.4, 3, 1, 1.15, 'metal', NAVY], [-5.4, 7.4, 2.4, 2.4, 2.4, 'metal', 0xc8a04a], [-11.6, 9, 1, 3, 1.15, 'metal', NAVY], [-1.4, -11.4, 1.2, 1.2, 1.2, 'metal', 0xc8a04a],
    [-14.6, 12, 0.7, 0.7, 2.2, 'glow', POWER],
    [-4.4, 0, 0.8, 3.4, 0.45, 'metal', NAVY], [-3.6, 0, 0.8, 3.4, 0.9, 'metal', NAVY],
  ], [[0, 0, 6.4, 5.4, 1.3, 'metal', NAVY], [0, 0, 1.6, 1.6, 2.2, 'glow', POWER, 1.3]])],
  spawns: spawns(22, STARTS),
  kits: kits([{ kind: 'medkit', x: 0, z: -10 }, { kind: 'sphere', x: -9, z: -3 }]),
};

export const MAPS: Readonly<Record<MapId, ArenaMap>> = { astillero, cantera, selva, playa, ciudad, desierto, nieve, volcan, fabrica, oceano, alien, espacio };
