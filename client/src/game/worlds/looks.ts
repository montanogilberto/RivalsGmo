import type { Finish, MapId } from '@asalto/shared';
import type { SkyConfig } from '../sky/config';
import type { VolumeLook } from '../Volume';
import type { SurfaceKind } from '../textures';
import type { ShapeName, ShapeOptions } from './generators';
import type { Relief } from './terrain';
import type { Weather } from './weather';

/** Many of one shape outside the walls, placed at random but the same for everybody. */
export type Layer = { [S in ShapeName]: { shape: S; options?: ShapeOptions<S> } }[ShapeName] & {
  color: number; count: number;
  /** Metres from the wall: where they begin, and how much further they reach. */
  from: number; depth: number;
  size: readonly [number, number]; stretch?: readonly [number, number, number];
  /** Keeps its front towards the arena. */
  facing?: boolean;
  sink?: number; variants?: number;
  /** Shines by itself, this much. */
  glow?: number; rough?: number;
  /** What it is made of, when it is not what its shape usually is. */
  surface?: SurfaceKind;
};
export interface Look {
  sun: { height: number; side: number; color: number; strength: number }; sky: SkyConfig; haze: number; fog: readonly [number, number]; above: number; below: number; fill: number;
  /** Nothing at all in space. */
  outside: { finish: Finish; color: number } | null;
  /** Hills around it. Without this the land outside is flat. */
  relief?: Relief;
  /** Light that can be seen in the air: shafts, mist and halos. */
  volume?: VolumeLook;
  /** Sea in front of it, or on top. */
  water?: 'beach' | 'under';
  layers?: readonly Layer[]; weather?: readonly Weather[];
  /** Strings of papel picado across the arena. */
  flags?: boolean;
}

/**
 * How every arena looks. Sky, sun, light, air and scenery of the ten worlds come from Super GMO (`rendering/client/src/worlds`):
 * the numbers are the same, except for distances, which there were measured from a path.
 */
export const LOOKS: Readonly<Record<MapId, Look>> = {
  astillero: {
    volume: { sun: 0.9, mist: 0.3 },
    sun: { height: 38, side: 35, color: 0xfff0d8, strength: 3.6 }, haze: 0xa9c3cf, fog: [30, 150], above: 0xbfdcf0, below: 0x6f6a5e, fill: 1.1, outside: { finish: 'concrete', color: 0x6f7a7c }, flags: true,
    sky: { air: { rayleigh: [1, 1, 1], mie: 2 }, brightness: 0.42, clouds: { cover: 0.52, color: 0xffffff }, disc: { color: 0xfff4dd, size: 1.4 } },
  },
  cantera: {
    relief: { height: 24, from: 24, to: 130, kind: 'hills' }, volume: { sun: 2.4, mist: 0.35 },
    sun: { height: 24, side: -50, color: 0xffc98a, strength: 4 }, haze: 0xe8b98a, fog: [28, 140], above: 0xf3cfae, below: 0x9a6a44, fill: 1.05, outside: { finish: 'sand', color: 0xcb9a62 }, flags: true,
    sky: { air: { rayleigh: [1, 0.95, 0.9], mie: 4, soot: [0, 0.25, 0.7] }, brightness: 0.4, clouds: { cover: 0.4, color: 0xffe3c4 }, disc: { color: 0xffd7a0, size: 1.8 } },
    layers: [
      { shape: 'crag', options: { r: 2.6, h: 5, taper: 0.84, strata: 10, rough: 0.4, wide: 1.7 }, variants: 4, color: 0xb5703f, count: 26, from: 34, depth: 45, size: [2, 4.2], sink: 0.4 },
      { shape: 'boulder', options: { rough: 0.45, cuts: 7, flat: 0.8 }, variants: 3, color: 0xc08050, count: 30, from: 13, depth: 24, size: [0.8, 3] },
    ],
  },
  selva: {
    volume: { sun: 1.7, mist: 0.5, height: 7 },
    sun: { height: 38, side: 52, color: 0xffc890, strength: 3.6 }, haze: 0x86ab9b, fog: [22, 115], above: 0xdcf2e6, below: 0x8a8058, fill: 1.1, outside: { finish: 'grass', color: 0x4c7a36 },
    sky: { air: { rayleigh: [1, 1.08, 1], mie: 1.6, forward: 0.74 }, brightness: 0.62, clouds: { cover: 0.42, color: 0xfffaf0 }, disc: { color: 0xfff0cc, size: 1.1 } },
    layers: [
      { shape: 'crag', options: { h: 1.6, taper: 0.75, strata: 5, rough: 0.5, wide: 1.5 }, color: 0x6f7a6c, count: 26, from: 6, depth: 22, size: [1.4, 3.4], sink: 0.15 },
      { shape: 'ruin', options: { kind: 'colonnade', columns: 5, h: 6 }, color: 0x9aa196, count: 5, from: 7, depth: 6, size: [1, 1.3], facing: true },
    ],
    weather: [{ count: 220, color: 0xf4ffc8, size: 0.035, velocity: [0.12, 0.05, 0], sway: 0.9, opacity: 0.55, light: true }, { count: 70, color: 0xe8ff9a, size: 0.05, velocity: [0.05, 0.02, 0], sway: 1.6, opacity: 0.9, light: true }],
  },
  playa: {
    relief: { height: 13, from: 14, to: 120, kind: 'dunes', shore: true }, volume: { sun: 0.4 }, water: 'beach',
    sun: { height: 55, side: 35, color: 0xffecc4, strength: 3.6 }, haze: 0xb4dbe6, fog: [50, 260], above: 0xe2f4ff, below: 0xb39a68, fill: 1, outside: { finish: 'sand', color: 0xcfae74 },
    sky: { air: { rayleigh: [1, 1, 1], mie: 1, forward: 0.78 }, brightness: 0.8, clouds: { cover: 0.42 }, disc: { color: 0xfff4d8, size: 1.1 } },
    layers: [
      { shape: 'crag', options: { h: 3, taper: 0.62, strata: 6, rough: 0.5, wide: 1.2 }, variants: 3, color: 0xa39a88, count: 26, from: 14, depth: 40, size: [1.4, 4.4], sink: 0.25 },
      { shape: 'boulder', options: { rough: 0.4, cuts: 5, flat: 0.7 }, variants: 3, color: 0xa39a88, count: 24, from: 2, depth: 8, size: [0.6, 2] },
    ],
    weather: [{ count: 150, color: 0xffffff, size: 0.035, velocity: [0.9, 0.05, 0.35], sway: 0.6, opacity: 0.45 }],
  },
  ciudad: {
    volume: { sun: 1.6, mist: 0.5 },
    sun: { height: 24, side: 40, color: 0xffae78, strength: 4 }, haze: 0xb87450, fog: [20, 120], above: 0xa9b4da, below: 0x6a5650, fill: 1.5, outside: { finish: 'asphalt', color: 0x5f5a58 },
    sky: { air: { rayleigh: [1, 0.95, 0.75], mie: 7, soot: [0, 0.22, 0.7], forward: 0.82 }, brightness: 0.4, clouds: { cover: 0.55, color: 0xffc49a, speed: 1.6 }, disc: { color: 0xffd9a0, size: 2 }, horizon: { color: 0xff6a24, strength: 0.28 } },
    layers: [
      { shape: 'building', options: { floors: 5, bays: 4, damage: 0.3 }, variants: 3, color: 0xa89f98, count: 20, from: 7, depth: 3, size: [1, 1.2], facing: true },
      { shape: 'building', options: { floors: 9, bays: 4, damage: 0.45 }, variants: 2, color: 0x8a7f7a, count: 18, from: 22, depth: 12, size: [1.2, 1.6], facing: true },
      { shape: 'rubble', options: { pieces: 14, blocky: true }, variants: 3, color: 0x9a918a, count: 18, from: 1.6, depth: 2.4, size: [0.9, 1.9] },
    ],
    weather: [{ count: 420, color: 0x55504e, size: 0.06, velocity: [-0.7, -0.35, 0.1], sway: 0.6, opacity: 0.6 }, { count: 90, color: 0xff9a3c, size: 0.035, velocity: [-0.5, 0.8, 0.1], sway: 0.9, opacity: 0.9, light: true }],
  },
  desierto: {
    relief: { height: 26, from: 18, to: 130, kind: 'dunes' }, volume: { sun: 0.8, mist: 0.5, height: 5 },
    sun: { height: 46, side: 60, color: 0xffd9a0, strength: 4 }, haze: 0xdcb080, fog: [28, 150], above: 0xfff0d8, below: 0xb98a52, fill: 1.05, outside: { finish: 'sand', color: 0xddb377 },
    sky: { air: { rayleigh: [1, 1, 0.95], mie: 2.6, soot: [0, 0.1, 0.35], forward: 0.8 }, brightness: 0.72, clouds: { cover: 0.24, color: 0xfff2dc }, disc: { color: 0xfff0c8, size: 1.3 } },
    layers: [
      { shape: 'crag', options: { r: 2.4, h: 6.5, taper: 0.82, strata: 9, rough: 0.42, wide: 1.8 }, variants: 4, color: 0xc8885a, count: 34, from: 14, depth: 40, size: [1, 2.8], sink: 0.4, facing: true },
      { shape: 'arch', options: { span: 5, h: 4, thick: 1.1, rough: 0.6 }, variants: 2, color: 0xc8885a, count: 6, from: 8, depth: 8, size: [1.4, 2.2], sink: 0.3, facing: true },
    ],
    weather: [{ count: 420, color: 0xe6c690, size: 0.045, velocity: [-3.2, -0.1, 0.4], sway: 0.5, opacity: 0.55 }],
  },
  nieve: {
    relief: { height: 38, from: 16, to: 90, kind: 'peaks' }, volume: { sun: 1, mist: 0.8, height: 4 },
    sun: { height: 34, side: -42, color: 0xbcd6ff, strength: 2.6 }, haze: 0x86a6cc, fog: [16, 90], above: 0xc4dcff, below: 0xa8bdd8, fill: 1.4, outside: { finish: 'snow', color: 0xe6eff8 },
    sky: { gradient: { top: 0x060f2a, middle: 0x3f6494, bottom: 0x6f8fb0 }, air: { rayleigh: [0.6, 0.9, 1.2], mie: 1.2, forward: 0.7 }, brightness: 0.07, disc: { color: 0xf4fbff, size: 2 }, stars: 0.9, aurora: { low: 0x2affa0, high: 0x7a4aff, strength: 0.5 } },
    layers: [
      { shape: 'crag', options: { r: 2.6, h: 6, taper: 0.88, strata: 7, rough: 0.55, wide: 1.9 }, variants: 4, color: 0xb4d4ea, count: 26, from: 11, depth: 22, size: [1, 2.2], sink: 0.4, facing: true, rough: 0.5, surface: 'ice' },
      { shape: 'shards', options: { count: 7 }, variants: 3, color: 0x9fd2ea, count: 40, from: 2, depth: 9, size: [1.8, 4.2], sink: 0.05, rough: 0.2 },
    ],
    weather: [{ count: 1200, color: 0xffffff, size: 0.05, velocity: [-1.3, -1.7, 0.3], sway: 0.7, opacity: 0.85 }],
  },
  volcan: {
    relief: { height: 34, from: 22, to: 100, kind: 'peaks' }, volume: { sun: 1.1, mist: 0.7, height: 5 },
    sun: { height: 30, side: 20, color: 0xffc49a, strength: 3.4 }, haze: 0x5e2a1e, fog: [18, 95], above: 0xe8c8c0, below: 0xd8704c, fill: 1.35, outside: { finish: 'lava', color: 0x463a3e },
    sky: { gradient: { top: 0x0a0508, middle: 0x3a120a, bottom: 0x3a1008 }, air: { rayleigh: [1.2, 0.7, 0.4], mie: 9, soot: [0, 0.7, 1.4], forward: 0.8 }, brightness: 0.12, clouds: { cover: 0.72, color: 0x9a6a5c, speed: 2.5 }, disc: { color: 0xff7a30, size: 1.6 }, horizon: { color: 0xff4a10, strength: 0.7 } },
    layers: [
      { shape: 'basalt', options: { rows: 4 }, variants: 3, color: 0x5a4d52, count: 34, from: 2.5, depth: 5, size: [1.4, 2.6], stretch: [1, 1.7, 1], sink: 0.15 },
      { shape: 'basalt', options: { rows: 6 }, variants: 3, color: 0x42383c, count: 34, from: 13, depth: 20, size: [2.4, 5], stretch: [1, 2.2, 1], sink: 0.2 },
    ],
    weather: [{ count: 420, color: 0xff7a24, size: 0.05, velocity: [0.35, 1.3, 0.1], sway: 0.8, opacity: 0.95, light: true }, { count: 260, color: 0x4a4242, size: 0.06, velocity: [0.5, -0.5, 0.1], sway: 0.7, opacity: 0.6 }],
  },
  fabrica: {
    volume: { sun: 1, mist: 0.4 },
    sun: { height: 62, side: 25, color: 0xffe2b8, strength: 2.8 }, haze: 0x434a4e, fog: [22, 90], above: 0xc2d4e4, below: 0x8a6a48, fill: 1.4, outside: { finish: 'concrete', color: 0x484d52 },
    sky: { gradient: { top: 0x14181d, middle: 0x3d4752, bottom: 0x22272d } },
    weather: [{ count: 200, color: 0xffb24a, size: 0.04, velocity: [0.2, -1.6, 0], sway: 0.4, opacity: 0.9, light: true }],
  },
  oceano: {
    relief: { height: 14, from: 8, to: 60, kind: 'hills' }, volume: { sun: 2.6, mist: 0.35, height: 30 }, water: 'under',
    sun: { height: 72, side: 20, color: 0x9ff0ff, strength: 2.6 }, haze: 0x126a86, fog: [6, 62], above: 0x8fe4f0, below: 0x3c7a78, fill: 1.5, outside: { finish: 'sand', color: 0x8aa58c },
    sky: { gradient: { top: 0x4fd0dc, middle: 0x16708c, bottom: 0x06283c } },
    layers: [
      { shape: 'coral', variants: 3, color: 0xff6f61, count: 24, from: 1.5, depth: 7, size: [3.4, 6] }, { shape: 'coral', options: { kind: 'fan' }, variants: 3, color: 0xd65adb, count: 24, from: 1.5, depth: 8, size: [3.4, 6], facing: true },
      { shape: 'coral', options: { kind: 'tubes' }, variants: 2, color: 0xf2d24a, count: 18, from: 1.5, depth: 6, size: [2.6, 4.6] },
      { shape: 'crag', options: { r: 1.8, h: 5, taper: 0.6, strata: 5, rough: 0.8, wide: 1.4 }, variants: 3, color: 0x5f7f86, count: 26, from: 9, depth: 18, size: [1.2, 2.4], sink: 0.3 },
      { shape: 'arch', options: { span: 5, h: 4, thick: 0.9, rough: 0.8 }, color: 0x5f7f86, count: 5, from: 7, depth: 4, size: [1.4, 2], sink: 0.3, facing: true },
    ],
    weather: [{ count: 180, color: 0xe4fbff, size: 0.07, velocity: [0.1, 0.9, 0], sway: 0.5, opacity: 0.6 }, { count: 380, color: 0xd8f8ff, size: 0.03, velocity: [0.12, -0.06, 0.04], sway: 0.7, opacity: 0.45 }],
  },
  alien: {
    relief: { height: 28, from: 18, to: 110, kind: 'peaks' }, volume: { sun: 1, mist: 0.8, height: 4 },
    sun: { height: 42, side: -35, color: 0xf0dcff, strength: 3 }, haze: 0x54308e, fog: [20, 110], above: 0xc4c4f0, below: 0x5ab8a0, fill: 1.35, outside: { finish: 'flesh', color: 0x6a3a86 },
    sky: { gradient: { top: 0x080418, middle: 0x1c0c34, bottom: 0x2a1450 }, air: { rayleigh: [3.6, 0.7, 1.1], mie: 1, forward: 0.72 }, brightness: 0.09, clouds: { cover: 0.34, color: 0xf0a8e8, speed: 0.7 }, disc: { color: 0xffd2f4, size: 4.5 }, stars: 0.9, nebula: 0x3a1048 },
    layers: [
      { shape: 'tendrils', options: { arms: 5 }, variants: 3, color: 0x9a5cc0, count: 40, from: 3, depth: 18, size: [3, 7], sink: 0.04, rough: 0.45 }, { shape: 'tendrils', options: { arms: 2, curl: 0.5, thick: 0.12, bulb: 0 }, variants: 3, color: 0x5c3a7e, count: 30, from: 4, depth: 22, size: [4, 9], sink: 0.04, rough: 0.45 },
      { shape: 'shards', options: { count: 6, slim: 0.13 }, variants: 3, color: 0x4af0c8, count: 30, from: 2, depth: 8, size: [2.4, 4.6], glow: 0.55 }, { shape: 'arch', options: { span: 6, h: 5, thick: 0.6, rough: 0.7 }, variants: 2, color: 0x5c3a7e, count: 6, from: 8, depth: 9, size: [1.5, 2.4], sink: 0.2, facing: true, rough: 0.45, surface: 'flesh' },
    ],
    weather: [{ count: 260, color: 0x7affc8, size: 0.07, velocity: [0.2, 0.35, 0.1], sway: 1.4, opacity: 0.85, light: true }, { count: 220, color: 0xc89aff, size: 0.04, velocity: [0.1, 0.2, 0.05], sway: 1, opacity: 0.7, light: true }],
  },
  espacio: {
    volume: { sun: 0 },
    sun: { height: 36, side: 65, color: 0xffffff, strength: 3.8 }, haze: 0x04050f, fog: [200, 900], above: 0x8fa8ff, below: 0x7a4ab8, fill: 1, outside: null,
    sky: { gradient: { top: 0x04050f, middle: 0x070a1c, bottom: 0x05040f }, disc: { color: 0xfff6e0, size: 1.2 }, stars: 1.6, nebula: 0x3a1f7a },
    weather: [{ count: 200, color: 0xbcd0ff, size: 0.04, velocity: [-1.8, 0, 0.2], sway: 0.2, opacity: 0.6, light: true }],
  },
};
