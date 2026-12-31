import type { Air } from './scattering';
export interface SkyConfig {
  /** Scattering. Without it only `gradient` is drawn. */
  air?: Air;
  gradient?: { top: number; middle: number; bottom: number };
  /** Average brightness of what the air scatters. */
  brightness?: number;
  clouds?: { cover: number; color?: number; speed?: number };
  /** The sun or moon itself; size in degrees. */
  disc?: { color: number; size: number };
  stars?: number;
  nebula?: number;
  aurora?: { low: number; high: number; strength: number };
  horizon?: { color: number; strength: number };
}
