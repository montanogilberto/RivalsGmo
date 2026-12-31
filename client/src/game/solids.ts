import { BoxGeometry, BufferAttribute, Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import type { Finish } from '@asalto/shared';
import { noise3 } from './worlds/noise';

/** Metres one repeat of the texture covers. */
export const METRES: Readonly<Record<Finish, number>> = { concrete: 4, metal: 2.6, wood: 1.6, stone: 3, sand: 5, plaster: 5, dirt: 3.7, grass: 2.8, bark: 1.8, snow: 5.5, ice: 3.3, asphalt: 5.9, coral: 1, flesh: 2.6, lava: 5, glow: 1.6 };
/** Width of the worn edge, in metres, and how unevenly it broke (0 = machined). What is solid for the rules is the full box: this only takes away a few centimetres at the very corner. */
const EDGE: Readonly<Record<Finish, readonly [width: number, chips: number]>> = {
  concrete: [0.05, 0.6], metal: [0.025, 0], wood: [0.025, 0.2], stone: [0.09, 1], sand: [0.16, 0.5], plaster: [0.06, 0.7], dirt: [0.12, 1], grass: [0.1, 1], bark: [0.08, 0.8], snow: [0.16, 0.6], ice: [0.08, 0.9], asphalt: [0.05, 0.8], coral: [0.12, 1], flesh: [0.2, 0.5], lava: [0.1, 1], glow: [0.09, 0.8],
};

/** Places along one side: the edge itself, where the flat part begins, and as many steps between as asked. */
const stops = (half: number, r: number, inner: number) => [-half, ...Array.from({ length: inner + 1 }, (_, i) => -half + r + (i / inner) * (half - r) * 2), half];

/** A box whose texture keeps its size in metres, with worn edges that catch the light, darker towards its foot, where less sky reaches it. */
export function solidBox(finish: Finish, w: number, h: number, d: number, x: number, y: number, z: number): BufferGeometry {
  const [width, chips] = EDGE[finish]; const r = Math.min(width, Math.min(w, h, d) * 0.22);
  // Small pieces are drawn with as few triangles as they can.
  const cut = (n: number) => (chips > 0.3 && r > 0.03 ? Math.max(1, Math.min(60, Math.round(n / 0.45))) : 1);
  const xs = stops(w / 2, r, cut(w)); const ys = stops(h / 2, r, Math.max(cut(h), Math.round(h / 0.8), 1)); const zs = stops(d / 2, r, cut(d));
  const g = new BoxGeometry(1, 1, 1, xs.length - 1, ys.length - 1, zs.length - 1); const pos = g.getAttribute('position'); const nor = g.getAttribute('normal'); const uv = g.getAttribute('uv');
  const colors = new Float32Array(pos.count * 3); const m = METRES[finish]; const at = (list: number[], v: number) => list[Math.round((v + 0.5) * (list.length - 1))]!; const grounded = y < 0.01; const off = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    const [nx, ny] = [nor.getX(i), nor.getY(i)]; const [px, py, pz] = [at(xs, pos.getX(i)), at(ys, pos.getY(i)), at(zs, pos.getZ(i))];
    // How far this corner is past the flat parts, in each direction; the foot stays square on the ground.
    const past = (v: number, half: number) => (Math.abs(v) > half - r + 1e-6 ? Math.sign(v) : 0); off.set(past(px, w / 2), grounded && py < 0 ? 0 : past(py, h / 2), past(pz, d / 2)); const sides = Math.abs(off.x) + Math.abs(off.y) + Math.abs(off.z);
    const p = new Vector3(px + x, py + y + h / 2, pz + z);
    if (sides > 1) { const chip = chips ? Math.max(0, noise3(p.x * 2.3 + 90, p.y * 2.3 + 90, p.z * 2.3 + 90, 19) - 0.42) * chips * 1.5 : 0; p.addScaledVector(off, -r * (0.3 + Math.min(0.6, chip))); off.normalize(); nor.setXYZ(i, off.x, off.y, off.z); }
    pos.setXYZ(i, p.x, p.y, p.z);
    if (Math.abs(ny) > 0.5) uv.setXY(i, p.x / m, p.z / m); else if (Math.abs(nx) > 0.5) uv.setXY(i, p.z / m, p.y / m); else uv.setXY(i, p.x / m, p.y / m);
    const k = ny > 0.5 ? 1 : ny < -0.5 ? 0.45 : 0.55 + 0.45 * Math.min(1, p.y / 1.6); colors.fill(sides > 1 ? Math.min(1.12, k * 1.12) : k, i * 3, i * 3 + 3);
  }
  g.setAttribute('color', new BufferAttribute(colors, 3)); return g;
}

type P3 = readonly [number, number, number];
/** A square bar between two points. */
export function strut(finish: Finish, a: P3, b: P3, thick: number): BufferGeometry {
  const from = new Vector3(...a); const way = new Vector3(...b).sub(from); const g = solidBox(finish, thick, way.length(), thick, 0, 0, 0);
  return g.applyMatrix4(new Matrix4().compose(from, new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), way.normalize()), new Vector3(1, 1, 1)));
}
/** A lattice girder: four chords and the diagonals of every side. */
export function girder(finish: Finish, a: P3, b: P3, wide: number, thick = wide * 0.13): BufferGeometry[] {
  const from = new Vector3(...a); const to = new Vector3(...b); const way = to.clone().sub(from); const n = Math.max(1, Math.round(way.length() / (wide * 1.15))); way.normalize();
  const u = new Vector3().crossVectors(way, Math.abs(way.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)).normalize().multiplyScalar(wide / 2); const v = new Vector3().crossVectors(way, u).normalize().multiplyScalar(wide / 2);
  const corner = (k: number, t: number): P3 => { const p = from.clone().lerp(to, t).addScaledVector(u, k === 0 || k === 3 ? 1 : -1).addScaledVector(v, k < 2 ? 1 : -1); return [p.x, p.y, p.z]; };
  const out: BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) { out.push(strut(finish, corner(k, 0), corner(k, 1), thick)); for (let i = 0; i < n; i++) { const [p, q] = (i + k) % 2 ? [k, (k + 1) % 4] : [(k + 1) % 4, k]; out.push(strut(finish, corner(p, i / n), corner(q, (i + 1) / n), thick * 0.62)); } }
  return out;
}
