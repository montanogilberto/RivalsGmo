import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, IcosahedronGeometry, Vector3 } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm2, hash2, noise3, seededRandom } from './noise';
import { bake, box, cone, cyl } from './shapes';

/**
 * Shapes grown from a seed. Every one takes the same three things, so the environment can ask for any of them:
 * the seed, how fine to draw it (0 far or weak device .. 2 close on a strong one) and its options.
 * The seed decides the shape and the detail only how finely it is cut, so a rock is the same rock on every device.
 * Vertex colours carry shading in the hollows (white = open), multiplied into the material's colour.
 * None of them is ever used for collisions: those are the boxes of the shared level.
 */
export type Detail = 0 | 1 | 2;
export type Generator<O> = (seed: number, detail: Detail, options: O) => BufferGeometry;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** Joins equal corners so light runs smoothly over them. */
function smooth(g: BufferGeometry): BufferGeometry {
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  const out = mergeVertices(g, 1e-4);
  out.computeVertexNormals();
  g.dispose();
  return out;
}
function paint(g: BufferGeometry, shade: (x: number, y: number, z: number, i: number) => number): BufferGeometry {
  const p = g.getAttribute('position'); const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) colors.fill(clamp(shade(p.getX(i), p.getY(i), p.getZ(i), i), 0.05, 1.6), i * 3, i * 3 + 3);
  g.setAttribute('color', new BufferAttribute(colors, 3));
  return g;
}
/** Only merges pieces with the same attributes; pieces from `shapes.ts` have no index. */
function join(...parts: BufferGeometry[]): BufferGeometry {
  const flat = parts.map((p) => { const f = p.index ? p.toNonIndexed() : p; f.deleteAttribute('uv'); return f; });
  const g = mergeGeometries(flat);
  for (const p of [...parts, ...flat]) p.dispose();
  return g;
}

export interface BoulderOptions { /** How lumpy, 0..1. */ rough?: number; /** Flat faces where pieces broke off. */ cuts?: number; /** Height compared with its width. */ flat?: number; /** Bowls left by impacts. */ craters?: number }
/** Radius about 1, centred at its middle. */
export const boulder: Generator<BoulderOptions> = (seed, detail, { rough = 0.35, cuts = 6, flat = 0.8, craters = 0 }) => {
  const rand = seededRandom(seed);
  const direction = () => { const y = rand() * 2 - 1; const a = rand() * Math.PI * 2; const r = Math.sqrt(1 - y * y); return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r); };
  const planes = Array.from({ length: cuts }, () => ({ n: direction(), d: 0.62 + rand() * 0.24 }));
  const bowls = Array.from({ length: craters }, () => ({ n: direction(), r: 0.25 + rand() * 0.4 }));
  const g = new IcosahedronGeometry(1, [1, 3, 5][detail]);
  const p = g.getAttribute('position'); const v = new Vector3(); const dir = new Vector3();
  for (let i = 0; i < p.count; i++) {
    dir.fromBufferAttribute(p, i).normalize();
    const lumps = noise3(dir.x * 1.6 + 9, dir.y * 1.6 + 9, dir.z * 1.6 + 9, seed); const fine = noise3(dir.x * 5 + 9, dir.y * 5 + 9, dir.z * 5 + 9, seed + 1);
    v.copy(dir).multiplyScalar(1 + (lumps - 0.5) * rough * 1.6 + (fine - 0.5) * rough * 0.35);
    for (const { n, d } of planes) { const over = v.dot(n) - d; if (over > 0) v.addScaledVector(n, -over * 0.88); }
    for (const { n, r } of bowls) { const away = dir.distanceTo(n) / r; if (away < 1.25) v.addScaledVector(dir, away < 1 ? (away * away - 1) * r * 0.4 : (1.25 - away) * 0.25 * r); }
    p.setXYZ(i, v.x, v.y * flat, v.z);
  }
  return paint(smooth(g), (x, y, z) => 0.62 + 0.42 * clamp(Math.hypot(x, y / flat, z) - 0.25) + clamp(y, -0.4, 0.4) * 0.35);
};

export interface CragOptions { /** Bottom radius; the top is `taper` of it. */ r?: number; h?: number; taper?: number; /** Layers of harder stone that stick out. */ strata?: number; rough?: number; /** Stretches it sideways into a wall. */ wide?: number }
/** A standing mass of stone or ice: sea stack, mesa, canyon wall, glacier front. Stands on y = 0. */
export const crag: Generator<CragOptions> = (seed, detail, { r = 1, h = 3, taper = 0.7, strata = 0, rough = 0.35, wide = 1 }) => {
  const around = [9, 18, 34][detail]!; const up = [5, 10, 20][detail]!;
  const g = new CylinderGeometry(1, 1, 1, around, up, false);
  g.translate(0, 0.5, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i); const y = p.getY(i); const z = p.getZ(i); const rim = Math.hypot(x, z);
    const [cx, cz] = rim > 0 ? [x / rim, z / rim] : [0, 0];
    const level = y * h;
    const layer = strata ? Math.floor(y * strata + noise3(cx * 0.8 + 5, cz * 0.8 + 5, 0, seed + 3) * 0.6) : 0;
    const bands = strata ? (hash2(layer, 5, seed) - 0.5) * 0.24 : 0;
    const body = 1 + (noise3(cx * 1.3 + 7, level * 0.45 / Math.max(0.6, r * 0.5) + 7, cz * 1.3 + 7, seed) - 0.5) * rough * 1.9
      + (noise3(cx * 4 + 7, level * 1.1 / Math.max(0.6, r * 0.5) + 7, cz * 4 + 7, seed + 1) - 0.5) * rough * 0.6;
    const width = r * (1 + (taper - 1) * y) * (body + bands) * (y > 0.999 ? 0.9 : 1);
    const top = y > 0.999 ? (noise3(x * 1.7 + 9, 0, z * 1.7 + 9, seed + 2) - 0.6) * h * 0.22 * rough * 2 : 0;
    p.setXYZ(i, cx * Math.min(rim, 1) * width * wide, level + top, cz * Math.min(rim, 1) * width);
  }
  return paint(smooth(g), (x, y, z) => 0.6 + 0.3 * clamp(y / h) + 0.5 * (Math.hypot(x / wide, z) / (r * (1 + (taper - 1) * clamp(y / h))) - 0.75));
};

/** Path of a tube: position for 0..1. */
type Path = (t: number) => Vector3;
/** A bent tube with a radius of its own at each point: trunks, roots, vines, coral, tentacles, pipes. `lobes` makes ridges along it. */
export function tube(path: Path, radius: (t: number, angle: number) => number, rings: number, sides: number, shade: (t: number) => number = () => 1): BufferGeometry {
  const pos: number[] = []; const col: number[] = []; const index: number[] = [];
  const side = new Vector3(1, 0, 0); const ahead = new Vector3(); const up = new Vector3();
  for (let i = 0; i <= rings; i++) {
    const t = i / rings; const at = path(t);
    ahead.copy(path(Math.min(1, t + 0.01))).sub(path(Math.max(0, t - 0.01))).normalize();
    // Carried from ring to ring, so the tube never twists.
    side.addScaledVector(ahead, -side.dot(ahead));
    if (side.lengthSq() < 1e-6) side.set(0, 0, 1).addScaledVector(ahead, -ahead.z);
    side.normalize(); up.crossVectors(ahead, side);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2; const r = radius(t, a); const c = shade(t);
      pos.push(at.x + (side.x * Math.cos(a) + up.x * Math.sin(a)) * r, at.y + (side.y * Math.cos(a) + up.y * Math.sin(a)) * r, at.z + (side.z * Math.cos(a) + up.z * Math.sin(a)) * r);
      col.push(c, c, c);
      if (i < rings) { const n = (k + 1) % sides; const [p, q, s, u] = [i * sides + k, i * sides + n, (i + 1) * sides + k, (i + 1) * sides + n]; index.push(p, q, s, q, u, s); }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
const wander = (seed: number, size: number) => (t: number, k: number) => (fbm2(t * 2.3 + k * 17, k * 3.1, seed, 2) - 0.5) * 2 * size;

export interface TrunkOptions { /** Radius of the trunk for a height of 1. */ thick?: number; roots?: number; branches?: number; /** How far the foot spreads. */ spread?: number; bend?: number }
/** Height 1, so instances stretch it to any height. Buttress roots at the foot, bare branches near the top. */
export const trunk: Generator<TrunkOptions> = (seed, detail, { thick = 0.03, roots = 5, branches = 4, spread = 2.4, bend = 0.05 }) => {
  const rand = seededRandom(seed); const off = wander(seed, bend);
  const path: Path = (t) => new Vector3(off(t, 1) * t, t, off(t, 2) * t);
  const phase = rand() * 6;
  const parts = [tube(path, (t, a) => {
    const foot = clamp(1 - t / 0.16) ** 2;
    return thick * (1 - t * 0.55) * (1 + foot * (spread - 1) * (0.45 + 0.55 * Math.cos(a * roots + phase)) + (1 - foot) * 0.1 * Math.cos(a * 7 + t * 9));
  }, [5, 9, 14][detail]!, [6, 9, 12][detail]!, (t) => 0.62 + 0.4 * clamp(t * 6))];
  if (detail > 0) for (let i = 0; i < branches; i++) {
    const from = 0.6 + rand() * 0.32; const a = rand() * Math.PI * 2; const long = 0.1 + rand() * 0.13; const start = path(from);
    parts.push(tube((t) => start.clone().add(new Vector3(Math.cos(a) * long * t, long * 0.75 * t * t + long * 0.2 * t, Math.sin(a) * long * t)), (t) => thick * 0.4 * (1 - t * 0.75), 3 + detail, 4 + detail));
  }
  return join(...parts);
};

/** A root that crosses the ground, half buried. About 2 long. */
export const root: Generator<{ thick?: number }> = (seed, detail, { thick = 0.09 }) => {
  const off = wander(seed, 0.35); const humps = 2 + (seed % 2);
  return tube((t) => new Vector3((t - 0.5) * 2, Math.abs(Math.sin(t * Math.PI * humps)) * thick * 1.3 * Math.sin(t * Math.PI) - thick * 0.5, off(t, 1)), (t) => thick * (0.35 + 0.65 * Math.sin(t * Math.PI)) * (1 - t * 0.35), [6, 10, 16][detail]!, [4, 5, 7][detail]!, () => 0.8);
};

/** Hangs from y = 0 down to about -1, with a few leaves. */
export const vine: Generator<{ thick?: number; leaves?: number }> = (seed, detail, { thick = 0.012, leaves = 9 }) => {
  const off = wander(seed, 0.12); const rand = seededRandom(seed);
  const path: Path = (t) => new Vector3(off(t, 1) * t * 1.6, -t, off(t, 2) * t);
  const parts = [tube(path, (t) => thick * (1.2 - t * 0.6), [4, 8, 14][detail]!, [3, 4, 5][detail]!, () => 0.75)];
  for (let i = 0; i < leaves; i++) {
    const at = path(0.12 + (i / leaves) * 0.86); const a = rand() * 6; const s = 0.035 + rand() * 0.03;
    parts.push(cone(s, s * 2.6, 3, 0xffffff, [at.x + Math.cos(a) * s, at.y - s, at.z + Math.sin(a) * s], [Math.PI + Math.sin(a) * 0.6, a, Math.cos(a) * 0.6], [1, 1, 0.25]));
  }
  return join(...parts);
};

export interface ArchOptions { span?: number; h?: number; thick?: number; rough?: number; /** A dark hollow behind it: the mouth of a cave. */ cave?: boolean; /** Teeth of ice or stone that hang from it. */ teeth?: number }
/** Natural arch or cave mouth that opens towards +z. Stands on y = 0. */
export const arch: Generator<ArchOptions> = (seed, detail, { span = 4, h = 3.4, thick = 1, rough = 0.4, cave = false, teeth = 0 }) => {
  const rand = seededRandom(seed);
  const path: Path = (t) => { const a = Math.PI * (1.04 - t * 1.08); return new Vector3(Math.cos(a) * span * 0.5, Math.sin(a) * h, 0); };
  const stone = tube(path, (t, a) => thick * (1.25 - 0.5 * Math.sin(t * Math.PI)) * (1 + (noise3(t * 5 + 3, Math.cos(a) * 1.4 + 3, Math.sin(a) * 1.4 + 3, seed) - 0.5) * rough * 2.2), [8, 16, 30][detail]!, [6, 10, 16][detail]!, (t) => 0.72 + 0.3 * Math.sin(t * Math.PI));
  const parts = [stone];
  if (cave) {
    parts.push(cyl(span * 0.52, span * 0.52, 0.1, 16, 0x08080a, [0, 0, -thick * 0.45], [Math.PI / 2, 0, 0], [1, 1, (h / span) * 1.95]));
    parts.push(paint(boulder(seed + 5, detail, { rough: 0.5, cuts: 5, flat: 0.8 }).scale(span * 0.85, h * 1.25, thick * 2.2).translate(0, h * 0.35, -thick * 2.6), (_x, y) => 0.6 + 0.35 * clamp(y / h)));
  }
  for (let i = 0; i < teeth; i++) { const t = 0.2 + (0.6 * (i + rand() * 0.7)) / teeth; const at = path(t); const long = h * (0.12 + rand() * 0.24); parts.push(cone(thick * 0.13, long, 5, 0xffffff, [at.x, at.y - thick * 0.65 - long * 0.4, (rand() - 0.5) * thick * 0.8], [Math.PI, 0, 0])); }
  return join(...parts);
};

/** Crystals that lean out from one point. Flat faces, on purpose. */
export const shards: Generator<{ count?: number; sides?: number; lean?: number; slim?: number }> = (seed, _detail, { count = 7, sides = 6, lean = 0.55, slim = 0.16 }) => {
  const rand = seededRandom(seed);
  return bake(...Array.from({ length: count }, (_, i) => {
    const a = i * 2.4 + rand(); const out = i === 0 ? 0.05 : 0.25 + rand() * 0.75; const h = (1 - out * 0.55) * (0.75 + rand() * 0.4); const r = slim * (0.7 + rand() * 0.6) * (1 - out * 0.3);
    const tilt = out * lean; const [tx, tz] = [Math.sin(a) * tilt, -Math.cos(a) * tilt]; const c = new Color().setScalar(0.8 + rand() * 0.2).getHex();
    const at = (y: number): [number, number, number] => [Math.cos(a) * (out * 0.3 + Math.sin(tilt) * y), Math.cos(tilt) * y, Math.sin(a) * (out * 0.3 + Math.sin(tilt) * y)];
    return [cyl(r * 0.86, r, h * 0.76, sides, c, at(h * 0.38), [tx, 0, tz]), cone(r * 0.86, h * 0.24, sides, 0xffffff, at(h * 0.88), [tx, 0, tz])];
  }).flat());
};

/** Six-sided columns of cooled lava, packed together. Width about 2, height about 1. */
export const basalt: Generator<{ rows?: number; r?: number }> = (seed, detail, { rows = 4, r = 0.3 }) => {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < rows + 1; i++) for (let k = 0; k < rows; k++) {
    const x = (i - rows / 2 + (k % 2) * 0.5) * r * 1.76; const z = (k - (rows - 1) / 2) * r * 1.52; const away = Math.hypot(x, z) / (rows * r);
    if (away > 1.02) continue;
    const h = clamp(1.08 - away * 0.75 + (hash2(i, k, seed) - 0.5) * 0.42, 0.12, 1.3); const c = new Color().setScalar(0.72 + hash2(k, i, seed) * 0.28).getHex();
    parts.push(cyl(r * 0.96, r, h, 6, c, [x, h / 2, z], [0, Math.PI / 6, 0]));
    if (detail > 1) parts.push(cyl(r * 0.86, r * 0.96, 0.03, 6, 0xffffff, [x, h + 0.012, z], [0, Math.PI / 6, 0]));
  }
  return bake(...parts);
};

export interface BuildingOptions { floors?: number; bays?: number; /** How much of it the war took, 0..1. */ damage?: number; wall?: number; trim?: number }
export const BAY = { w: 1.9, h: 2.3, d: 6 };
/** Which windows have the light on: apart, because they shine. Agrees with `building` for the same seed and options. */
export function buildingWindows(seed: number, { floors = 5, bays = 4, damage = 0.3 }: BuildingOptions): BufferGeometry {
  const out: BufferGeometry[] = [];
  eachBay(seed, floors, bays, damage, (x, y, i, k) => { if (hash2(i, k, seed + 9) < 0.2) out.push(box(1.02, 1.2, 0.04, 0xffffff, [x, y + 1.15, BAY.d / 2 - 0.2])); });
  return bake(...(out.length ? out : [box(0.01, 0.01, 0.01, 0xffffff)]));
}
function eachBay(seed: number, floors: number, bays: number, damage: number, use: (x: number, y: number, bay: number, floor: number) => void): void {
  for (let i = 0; i < bays; i++) {
    // The upper corner is bitten off, more at one side.
    const standing = floors - Math.floor(damage * floors * (hash2(i, 1, seed) * 0.5 + (hash2(0, 7, seed) < 0.5 ? i : bays - 1 - i) / bays * 0.7));
    for (let k = 0; k < standing; k++) use((i - (bays - 1) / 2) * BAY.w, k * BAY.h, i, k);
  }
}
/** Block of flats built bay by bay: recessed windows, ledges, balconies and broken upper floors. Faces +z, stands on y = 0. */
export const building: Generator<BuildingOptions> = (seed, detail, { floors = 5, bays = 4, damage = 0.3, wall = 0xffffff, trim = 0x8a8a8a }) => {
  const parts: BufferGeometry[] = []; const { w, h, d } = BAY; const front = d / 2; const tops = new Array<number>(bays).fill(0);
  eachBay(seed, floors, bays, damage, (x, y, i, k) => {
    tops[i] = k + 1;
    const broken = hash2(i, k, seed + 3) < damage * 0.35; const shade = new Color(wall).multiplyScalar(0.86 + hash2(i, k, seed + 5) * 0.2).getHex();
    if (detail === 0) { parts.push(box(w, h, d, shade, [x, y + h / 2, 0]), box(1.05, 1.25, 0.04, 0x10141b, [x, y + 1.15, front + 0.01])); return; }
    parts.push(box(w, h, d - 0.5, shade, [x, y + h / 2, -0.25]));
    // The wall around the window stands in front of the glass, so the hole has real depth.
    parts.push(box(w, 0.52, 0.5, shade, [x, y + 0.26, front - 0.25]), box(w, 0.55, 0.5, shade, [x, y + h - 0.275, front - 0.25]));
    for (const s of [-1, 1]) parts.push(box((w - 1.05) / 2, 1.24, 0.5, shade, [x + s * (1.05 / 2 + (w - 1.05) / 4), y + 1.14, front - 0.25]));
    parts.push(box(1.05, 1.24, 0.03, broken ? 0x050506 : 0x1a2230, [x, y + 1.14, front - 0.44]));
    if (!broken && detail > 1) parts.push(box(0.05, 1.24, 0.06, trim, [x, y + 1.14, front - 0.4]), box(1.05, 0.05, 0.06, trim, [x, y + 1.3, front - 0.4]));
    if (detail > 1) parts.push(box(1.25, 0.09, 0.18, trim, [x, y + 0.5, front + 0.05]));
    if (hash2(i, k, seed + 11) < 0.16 && k > 0) { parts.push(box(1.5, 0.12, 0.9, trim, [x, y + 0.28, front + 0.45])); for (let b = 0; b < (detail > 1 ? 6 : 2); b++) parts.push(box(0.05, 0.7, 0.05, 0x2b2b30, [x - 0.7 + b * (detail > 1 ? 0.28 : 1.4), y + 0.68, front + 0.86])); parts.push(box(1.5, 0.05, 0.05, 0x2b2b30, [x, y + 1.04, front + 0.86])); }
  });
  tops.forEach((k, i) => {
    const x = (i - (bays - 1) / 2) * w; const y = k * h;
    if (k === floors) parts.push(box(w, 0.4, 0.3, trim, [x, y + 0.2, front - 0.1]));
    else for (let j = 0; j < 3 + detail; j++) { const r = hash2(i * 7 + j, k, seed + 13); parts.push(box(0.35 + r * 0.7, 0.3 + r * 0.9, 0.4 + r, wall, [x + (r - 0.5) * w, y + 0.1, front - 0.4 - hash2(j, i, seed) * d * 0.7], [r, r * 5, r * 2])); if (detail > 0) parts.push(cyl(0.025, 0.025, 1.1, 4, 0x5b3324, [x + (r - 0.5) * w * 0.8, y + 0.4, front - 0.3], [r - 0.5, 0, r - 0.5])); }
  });
  parts.push(box(bays * w + 0.24, 0.35, 0.3, trim, [0, h - 0.05, front + 0.02]));
  return bake(...parts);
};

export interface BridgeOptions { span?: number; kind?: 'rope' | 'concrete' | 'pipes'; /** Its middle fell down. */ broken?: boolean }
/** Crosses along x at y = 0, `span` long. */
export const bridge: Generator<BridgeOptions> = (seed, detail, { span = 14, kind = 'concrete', broken = false }) => {
  const parts: BufferGeometry[] = []; const gap = (t: number) => broken && Math.abs(t - 0.52) < 0.13;
  if (kind === 'rope') {
    const sag = (t: number) => -4 * span * 0.07 * t * (1 - t); const n = [14, 26, 34][detail]!;
    for (let i = 0; i <= n; i++) { const t = i / n; if (gap(t) || hash2(i, 0, seed) < 0.1) continue; parts.push(box(span / n * 0.72, 0.07, 1.3, i % 3 ? 0x8a6a45 : 0x75583a, [(t - 0.5) * span, sag(t), 0], [(hash2(i, 1, seed) - 0.5) * 0.12, 0, (hash2(i, 2, seed) - 0.5) * 0.14])); }
    for (const z of [-0.68, 0.68]) for (const y of [0, 0.95]) parts.push(tube((t) => new Vector3((t - 0.5) * span, sag(t) + y, z), () => 0.035, [8, 14, 22][detail]!, 4, () => 0.55));
    if (detail > 0) for (let i = 1; i < n; i += 2) for (const z of [-0.68, 0.68]) parts.push(box(0.03, 0.95, 0.03, 0x6b5a40, [(i / n - 0.5) * span, sag(i / n) + 0.47, z]));
  } else if (kind === 'pipes') {
    for (const [i, c] of [0x9a4a2c, 0x5c7c8c, 0x8a8f96].entries()) { const r = 0.28 - i * 0.05; parts.push(cyl(r, r, span, [6, 10, 16][detail]!, c, [0, 0.35 + (i === 1 ? 0.1 : 0), (i - 1) * 0.72], [0, 0, Math.PI / 2])); for (let x = -span / 2 + 1; x < span / 2; x += 2.6) parts.push(cyl(r + 0.07, r + 0.07, 0.14, [6, 10, 16][detail]!, 0x4a525a, [x, 0.35 + (i === 1 ? 0.1 : 0), (i - 1) * 0.72], [0, 0, Math.PI / 2])); }
    for (const z of [-1.05, 1.05]) { parts.push(box(span, 0.16, 0.16, 0x39414a, [0, 0, z]), box(span, 0.12, 0.12, 0x39414a, [0, 1, z])); for (let x = -span / 2; x < span / 2 - 0.6; x += 1.3) parts.push(box(0.1, 1.5, 0.08, 0x39414a, [x + 0.65, 0.5, z], [0, 0, 0.75])); }
  } else {
    const n = 9;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; if (gap(t)) continue; const edge = broken && Math.abs(t - 0.52) < 0.24; parts.push(box(span / n, 0.6, 3.4, i % 2 ? 0xb8b4ae : 0xa9a59f, [(t - 0.5) * span, edge ? -0.12 : 0, 0], [0, 0, edge ? (t < 0.52 ? -0.14 : 0.14) : 0])); for (const z of [-1.6, 1.6]) parts.push(box(span / n, 0.7, 0.18, 0x8f8b86, [(t - 0.5) * span, 0.62, z])); if (edge) for (let k = 0; k < 5; k++) parts.push(cyl(0.03, 0.03, 1.4, 4, 0x6a3a26, [(t - 0.5) * span + (t < 0.52 ? 0.9 : -0.9), -0.2 - hash2(k, i, seed) * 0.3, -1.3 + k * 0.6], [0, 0, 1.2 + hash2(k, i, seed)])); }
    for (const x of [-0.36, 0.36]) parts.push(box(1, 7, 2.2, 0x9a968f, [x * span, -3.7, 0]), box(1.5, 0.6, 3.2, 0x8f8b86, [x * span, -0.5, 0]));
  }
  return bake(...parts.map((p) => { if (!p.index) return p; const f = p.toNonIndexed(); p.dispose(); return f; }));
};

export interface RuinOptions { kind?: 'colonnade' | 'wall' | 'gate'; columns?: number; h?: number }
/** What is left of a stone building. Faces +z, stands on y = 0. */
export const ruin: Generator<RuinOptions> = (seed, detail, { kind = 'colonnade', columns = 5, h = 4 }) => {
  const parts: BufferGeometry[] = []; const sides = [7, 12, 18][detail]!; const r = (i: number, k = 0) => hash2(i, k, seed);
  if (kind === 'wall') {
    const bw = 0.95; const bh = 0.5; const wide = columns * 2;
    for (let y = 0; y < h / bh; y++) for (let x = 0; x < wide / bw; x++) {
      const px = (x + (y % 2) * 0.5) * bw - wide / 2; const left = h * (0.35 + 0.65 * fbm2(px * 0.35 + 9, 1, seed, 2) * 1.3);
      if (y * bh > left) continue;
      parts.push(box(bw - 0.04, bh - 0.04, 0.75 + r(x, y) * 0.12, new Color().setScalar(0.72 + r(y, x) * 0.28).getHex(), [px + (r(x, y) - 0.5) * 0.05, y * bh + bh / 2, (r(y, x + 3) - 0.5) * 0.09], [0, (r(x, y + 5) - 0.5) * 0.05, 0]));
    }
  } else {
    const gap = 2.1; const n = kind === 'gate' ? 2 : columns;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * (kind === 'gate' ? 3.4 : gap); const tall = kind === 'gate' || r(i) > 0.45 ? h : h * (0.25 + r(i, 1) * 0.5); const drums = Math.ceil(tall / 0.9);
      parts.push(box(1.15, 0.3, 1.15, 0xe6e6e6, [x, 0.15, 0]));
      for (let k = 0; k < drums; k++) { const top = Math.min(tall, (k + 1) * 0.9); const lo = k * 0.9; const rad = 0.42 - lo * 0.012; parts.push(cyl(rad - 0.012, rad, top - lo - 0.02, sides, new Color().setScalar(0.76 + r(i, k + 3) * 0.24).getHex(), [x + (r(i, k + 9) - 0.5) * 0.05, 0.3 + (lo + top) / 2, (r(i, k + 12) - 0.5) * 0.05], [0, r(i, k), 0])); }
      if (tall === h) parts.push(cyl(0.56, 0.4, 0.28, sides, 0xf0f0f0, [x, h + 0.42, 0]), box(1.2, 0.2, 1.2, 0xe0e0e0, [x, h + 0.65, 0]));
      else if (detail > 0) parts.push(cyl(0.38, 0.4, 1.5, sides, 0xcfcfcf, [x + 0.7, 0.36, 1 + r(i, 6) * 0.6], [Math.PI / 2, 0, r(i, 7) * 2]));
    }
    for (let i = 0; i < n - 1; i++) if (kind === 'gate' || (r(i) > 0.45 && r(i + 1) > 0.45)) { const step = kind === 'gate' ? 3.4 : gap; parts.push(box(step + 1.1, 0.6, 1, 0xdadada, [(i + 0.5 - (n - 1) / 2) * step, h + 1.05, 0])); if (kind === 'gate') parts.push(box(step + 1.6, 0.3, 1.3, 0xc8c8c8, [0, h + 1.5, 0])); }
  }
  return bake(...parts);
};

export interface CoralOptions { kind?: 'branch' | 'fan' | 'tubes'; }
/** Height about 1. */
export const coral: Generator<CoralOptions> = (seed, detail, { kind = 'branch' }) => {
  const rand = seededRandom(seed); const parts: BufferGeometry[] = []; const sides = [4, 5, 6][detail]!;
  if (kind === 'tubes') {
    for (let i = 0; i < 9; i++) { const a = i * 2.4; const r = Math.sqrt(i / 9) * 0.34; const h = 0.45 + rand() * 0.6; const w = 0.055 + rand() * 0.04; parts.push(tube((t) => new Vector3(Math.cos(a) * r * (1 + t * 0.5), t * h, Math.sin(a) * r * (1 + t * 0.5)), (t) => w * (0.75 + t * 0.55), 3 + detail, sides, (t) => 0.55 + t * 0.6)); }
    return join(...parts);
  }
  const depth = kind === 'fan' ? 4 : 3;
  const grow = (from: Vector3, dir: Vector3, long: number, thick: number, left: number): void => {
    const to = from.clone().addScaledVector(dir, long); const bend = new Vector3(rand() - 0.5, rand() * 0.5, kind === 'fan' ? 0 : rand() - 0.5).multiplyScalar(long * 0.35);
    parts.push(tube((t) => from.clone().lerp(to, t).addScaledVector(bend, Math.sin(t * Math.PI)), (t) => thick * (1 - t * 0.3) * (left === 0 && t > 0.9 ? 1.15 : 1), 2 + detail, sides, (t) => 0.6 + (1 - left / depth) * 0.35 + t * 0.12));
    if (left === 0) return;
    for (let i = 0; i < (left === depth ? 3 : 2); i++) {
      const turn = kind === 'fan' ? new Vector3((i - (left === depth ? 1 : 0.5)) * 1.5, 0.55, (rand() - 0.5) * 0.12) : new Vector3(rand() * 2 - 1, 0.35 + rand() * 0.4, rand() * 2 - 1);
      grow(to, dir.clone().multiplyScalar(0.7).add(turn.multiplyScalar(0.75)).normalize(), long * 0.76, thick * 0.7, left - 1);
    }
  };
  grow(new Vector3(0, -0.04, 0), new Vector3(0, 1, 0), 0.32, kind === 'fan' ? 0.045 : 0.07, depth);
  return join(...parts);
};

export interface TendrilOptions { arms?: number; curl?: number; thick?: number; /** Swollen tips. */ bulb?: number }
/** Something that grows and is not a plant: arms that rise and curl. Height about 1. */
export const tendrils: Generator<TendrilOptions> = (seed, detail, { arms = 5, curl = 1, thick = 0.075, bulb = 1.8 }) => {
  const rand = seededRandom(seed);
  return join(...Array.from({ length: arms }, (_, i) => {
    const a = (i / arms) * Math.PI * 2 + rand(); const h = 0.6 + rand() * 0.45; const lean = 0.18 + rand() * 0.25; const twist = curl * (0.7 + rand() * 0.6);
    return tube((t) => { const roll = Math.max(0, t - 0.55) / 0.45; const c = roll * twist * 3.4; const r = 0.16 * twist; return new Vector3(Math.cos(a) * (lean * t + Math.sin(c) * r), h * Math.min(1, t / 0.6) - (1 - Math.cos(c)) * r * 0.8, Math.sin(a) * (lean * t + Math.sin(c) * r)); },
      (t, k) => thick * (1.25 - t) * (1 + 0.14 * Math.cos(k * 4 + t * 12)) + (t > 0.93 ? thick * 0.35 * bulb : 0), [7, 12, 18][detail]!, [5, 7, 9][detail]!, (t) => 0.55 + t * 0.65);
  }));
};

/** Ring of earth thrown up by a shell, 1 in radius. It sinks into the ground outside the path. */
export const crater: Generator<{ deep?: number }> = (seed, detail, { deep = 0.24 }) => {
  const around = [12, 22, 36][detail]!; const rings = [4, 7, 10][detail]!; const pos: number[] = []; const index: number[] = [];
  for (let i = 0; i <= rings; i++) for (let k = 0; k < around; k++) {
    const t = i / rings; const a = (k / around) * Math.PI * 2; const rough = noise3(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5, t * 2, seed);
    const r = t * (0.88 + rough * 0.24); const lip = Math.exp(-(((t - 0.68) / 0.16) ** 2)) * deep * (0.6 + rough * 0.9);
    pos.push(Math.cos(a) * r, t === 1 ? -0.03 : 0.012 + lip, Math.sin(a) * r);
    if (i < rings) { const n = (k + 1) % around; const [p, q, s, u] = [i * around + k, i * around + n, (i + 1) * around + k, (i + 1) * around + n]; index.push(p, q, s, q, u, s); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(index); g.computeVertexNormals();
  return paint(g, (x, _y, z) => 0.42 + 0.6 * clamp(Math.hypot(x, z) * 1.3 - 0.2));
};

/** Mound of broken pieces, about 2 wide. */
export const rubble: Generator<{ pieces?: number; blocky?: boolean }> = (seed, detail, { pieces = 12, blocky = false }) => {
  const rand = seededRandom(seed);
  return join(...Array.from({ length: pieces }, (_, i) => {
    const a = i * 2.4; const r = Math.sqrt(i / pieces); const s = (0.16 + rand() * 0.24) * (1.25 - r * 0.6); const y = (1 - r) * 0.42 + s * 0.3; const [q, w] = [rand() * 3, rand() * 3];
    if (blocky) return box(s * 2, s * 1.1, s * 1.5, new Color().setScalar(0.65 + rand() * 0.35).getHex(), [Math.cos(a) * r, y, Math.sin(a) * r], [q * 0.3, w, q * 0.25]);
    return boulder(seed + i * 13, Math.min(1, detail) as Detail, { cuts: 5, rough: 0.4 }).scale(s, s, s).rotateY(w).translate(Math.cos(a) * r, y, Math.sin(a) * r);
  }));
};

/** Every generator by name, for the data of the worlds. */
/** The crown of a palm: ribs that arch and hang, each with two rows of narrow leaves that droop from it. Its middle is at the top of the trunk. */
export const palm: Generator<{ fronds?: number; reach?: number }> = (seed, detail, { fronds = 13, reach = 2.9 }) => {
  const rand = seededRandom(seed); const pos: number[] = []; const col: number[] = []; const pairs = [9, 16, 22][detail]!;
  for (let k = 0; k < fronds; k++) {
    const a = (k / fronds) * Math.PI * 2 + rand() * 0.3; const long = reach * (0.8 + rand() * 0.35); const lift = 0.35 + rand() * 0.75; const drop = 1.5 + rand() * 0.8; const [cx, cz] = [Math.cos(a), Math.sin(a)]; const own = 0.8 + rand() * 0.35;
    const rib = (t: number) => new Vector3(cx * long * (t - 0.12 * t * t), lift * t * 1.6 - drop * t * t, cz * long * (t - 0.12 * t * t));
    const tri = (p: Vector3, q: Vector3, r: Vector3, u: number, v: number, w: number) => { for (const x of [p, q, r]) pos.push(x.x, x.y, x.z); for (const c of [u, v, w]) col.push(c * own, c * own, c * own * 0.92); };
    for (let i = 0; i < pairs; i++) {
      const t = 0.1 + (i / pairs) * 0.9; const p = rib(t); const q = rib(Math.min(1, t + 0.75 / pairs)); const size = 0.75 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.8)) * (0.85 + rand() * 0.3);
      for (const s of [-1, 1]) { const tip = p.clone().add(new Vector3(-cz * s * size + cx * size * 0.45, -size * (0.35 + rand() * 0.3), cx * s * size + cz * size * 0.45)); if (s > 0) tri(p, q, tip, 0.62, 0.62, 1.1); else tri(q, p, tip, 0.62, 0.62, 1.1); }
      const side = new Vector3(-cz, 0, cx).multiplyScalar(0.025 * (1.2 - t)); tri(p.clone().add(side), q, p.clone().sub(side), 0.8, 0.8, 0.8);
    }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3)); g.computeVertexNormals(); return g;
};

export const GENERATORS = { boulder, crag, trunk, root, vine, arch, shards, basalt, building, bridge, ruin, coral, tendrils, crater, rubble } as const;
export type ShapeName = keyof typeof GENERATORS;
export type ShapeOptions<S extends ShapeName> = Parameters<(typeof GENERATORS)[S]>[2];
/** Shapes with flat faces; the rest are lit smoothly. */
export const FACETED: ReadonlySet<ShapeName> = new Set(['shards', 'basalt', 'building', 'bridge', 'ruin']);
