import { BufferAttribute, PlaneGeometry, type BufferGeometry } from 'three';
import type { ArenaMap } from '@asalto/shared';
import { fbm2, noise2, ridge2 } from './noise';

/** The land around an arena. It is flat next to the walls, so it never shows inside. */
export interface Relief {
  /** Height of the furthest hills, and where they begin and are complete, in metres from the wall. */
  height: number; from: number; to: number;
  /** Dunes: long soft crests. Peaks: sharp ridges. Hills: round. */
  kind: 'dunes' | 'peaks' | 'hills';
  /** Goes down into the sea on the side of -Z. */
  shore?: boolean;
}
/** Of the sea in front of a beach. */
export const SEA_LEVEL = -0.35;
const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
type Limits = Pick<ArenaMap, 'halfX' | 'halfZ'>;

/** Height of the land. The water, the plants and the rocks ask here too, so they all agree. */
export function land(m: Limits, r: Relief | undefined, x: number, z: number): number {
  if (!r) return 0; const out = Math.max(Math.abs(x) - m.halfX, Math.abs(z) - m.halfZ) - 1; if (out <= 1) return 0;
  const shape = r.kind === 'dunes' ? ridge2(x * 0.016 + z * 0.006 + 31, z * 0.026 + 17, 41, 2) * 0.85 + fbm2(x * 0.06 + 9, z * 0.06 + 9, 43, 2) * 0.15 : r.kind === 'peaks' ? ridge2(x * 0.014 + 31, z * 0.014 + 17, 47, 4) : fbm2(x * 0.02 + 31, z * 0.02 + 17, 53, 3);
  const bumps = (noise2(x * 0.22 + 50, z * 0.22 + 50, 59) - 0.4) * 0.7 * step(1, 9, out);
  const y = bumps + step(r.from, r.to, out) * r.height * (0.15 + shape * 0.95);
  if (!r.shore) return y;
  const into = -z - m.halfZ - 2.5; const sea = step(0, 6, into); return y * (1 - sea) - Math.min(4, Math.max(0, into) * 0.13);
}

/** A sheet of 500 metres, finer near the arena. */
export function terrain(m: Limits, r: Relief, cells: number): BufferGeometry {
  const g = new PlaneGeometry(2, 2, cells, cells); g.rotateX(-Math.PI / 2); const p = g.getAttribute('position'); const uv = g.getAttribute('uv');
  // Nothing is lost under the arena: the first tenth of the cells crosses it.
  const spread = (t: number, half: number) => { const a = Math.abs(t); return Math.sign(t) * (a < 0.1 ? (a / 0.1) * half : half + ((a - 0.1) / 0.9) ** 2.1 * (250 - half)); };
  for (let i = 0; i < p.count; i++) { const x = spread(p.getX(i), m.halfX); const z = spread(p.getZ(i), m.halfZ); p.setXYZ(i, x, land(m, r, x, z) - 0.06, z); /* bent, or on far slopes the repeats would line up in rows */ uv.setXY(i, x / 4.5 + noise2(x * 0.035 + 80, z * 0.035 + 80, 67) * 3.4, z / 4.5 + noise2(x * 0.035 + 80, z * 0.035 + 80, 71) * 3.4); }
  g.computeVertexNormals(); const n = g.getAttribute('normal'); const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = 0.72 + 0.28 * n.getY(i) + (noise2(p.getX(i) * 0.05 + 70, p.getZ(i) * 0.05 + 70, 61) - 0.5) * 0.22; const wet = r.shore && p.getY(i) < SEA_LEVEL + 0.25 ? 0.62 : 1; colors.fill(k * wet, i * 3, i * 3 + 3); }
  g.setAttribute('color', new BufferAttribute(colors, 3)); return g;
}
