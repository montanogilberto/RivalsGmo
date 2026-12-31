import { BoxGeometry, BufferAttribute, CylinderGeometry, Vector3, type BufferGeometry } from 'three';
import type { Block } from '@asalto/shared';
import { noise3 } from './noise';

const METRES = { bark: 1.8, stone: 3 } as const;
/** Moss on what looks up; darker towards the ground, where less sky arrives. */
function age(g: BufferGeometry): BufferGeometry {
  const pos = g.getAttribute('position'); const nor = g.getAttribute('normal'); const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]; const k = 0.55 + 0.45 * Math.min(1, y / 1.4);
    const moss = Math.min(1, Math.max(0, nor.getY(i) * 1.3 - 0.25 + (noise3(x * 1.3, y * 1.3, z * 1.3, 7) - 0.5) * 1.1));
    colors.set([k * (1 - moss * 0.45), k * (1 - moss * 0.05), k * (1 - moss * 0.62)], i * 3);
  }
  g.setAttribute('color', new BufferAttribute(colors, 3)); return g;
}

/** A boulder that fills its box: what it stops is what is seen, except for a few centimetres at the corners. */
function rock(b: Block): BufferGeometry {
  const n = (m: number) => Math.max(3, Math.round(m / 0.4)); const g = new BoxGeometry(2, 2, 2, n(b.w), n(b.h), n(b.d)); const pos = g.getAttribute('position'); const p = new Vector3();
  const at = (i: number) => {
    p.fromBufferAttribute(pos, i); const [x, y, z] = [p.x, p.y, p.z];
    // Between a box and a ball, much nearer to the box; the foot stays square and sinks into the ground.
    const round = 0.3 * Math.min(1, (y + 1.4) / 1.6); const l = Math.max(1, p.length()); p.multiplyScalar(1 - round + (round * 1.22) / l);
    const wx = p.x * b.w / 2; const wy = (p.y + 1) * b.h / 2; const wz = p.z * b.d / 2; const f = 1.05 + (noise3(x * 1.7 + b.x, y * 1.7 + 5, z * 1.7 + b.z, 3) - 0.5) * 0.2 + (noise3(x * 4 + b.x, y * 4, z * 4 + b.z, 5) - 0.5) * 0.07;
    return [wx * f, y < -0.99 ? -0.1 : wy * f, wz * f] as const;
  };
  const out = Array.from({ length: pos.count }, (_, i) => at(i)); const uv = g.getAttribute('uv'); const nor = g.getAttribute('normal');
  out.forEach(([x, y, z], i) => { const [nx, ny] = [Math.abs(nor.getX(i)), Math.abs(nor.getY(i))]; if (ny > 0.5) uv.setXY(i, x / METRES.stone, z / METRES.stone); else if (nx > 0.5) uv.setXY(i, z / METRES.stone, y / METRES.stone); else uv.setXY(i, x / METRES.stone, y / METRES.stone); pos.setXYZ(i, x, y, z); });
  g.computeVertexNormals();
  // The six faces share their edges: one normal for each place, or the edges would show.
  const sums = new Map<string, Vector3>(); const key = (i: number) => out[i]!.map((v) => Math.round(v * 500)).join();
  for (let i = 0; i < pos.count; i++) { const k = key(i); const v = sums.get(k) ?? new Vector3(); sums.set(k, v.add(p.fromBufferAttribute(nor, i))); }
  for (let i = 0; i < pos.count; i++) { p.copy(sums.get(key(i))!).normalize(); nor.setXYZ(i, p.x, p.y, p.z); }
  return g;
}

/** Upright and wider at its foot, or lying along the longer side of its box. */
function wood(b: Block, lying: boolean): BufferGeometry {
  const long = lying ? Math.max(b.w, b.d) : b.h + 0.6; const r = lying ? b.h / 2 : b.w / 2; const sides = 14; const rows = Math.max(4, Math.round(long / 0.6));
  const g = new CylinderGeometry(r, r, long, sides, rows, !lying); const pos = g.getAttribute('position'); const uv = g.getAttribute('uv'); const nor = g.getAttribute('normal');
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]; const up = y + long / 2; const a = Math.atan2(z, x); const cap = Math.abs(nor.getY(i)) > 0.9;
    const foot = lying ? 0 : Math.max(0, 1 - up / 1.1) ** 2; const taper = lying ? 1 : 1 - (up / long) * 0.3;
    const f = taper * (1.02 + foot * (0.3 + 0.25 * Math.cos(a * 5 + b.x)) + 0.05 * Math.cos(a * 4 + up * 1.1 + b.z));
    pos.setXYZ(i, x * f, y, z * f); if (cap) uv.setXY(i, x / METRES.bark, z / METRES.bark); else uv.setXY(i, uv.getX(i) * Math.max(1, Math.round((Math.PI * 2 * r) / METRES.bark)), up / METRES.bark);
  }
  if (lying) { if (b.w > b.d) g.rotateZ(Math.PI / 2); else g.rotateX(Math.PI / 2); g.translate(0, r, 0); } else g.translate(0, long / 2 - 0.1, 0);
  return g;
}

export function naturalShape(b: Block): BufferGeometry {
  const g = b.look === 'rock' ? rock(b) : wood(b, b.look === 'log'); age(g); return g.translate(b.x, b.y, b.z);
}
export const mossy = age;
