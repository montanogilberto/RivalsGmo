import { Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, Vector3, type BufferGeometry, type Material } from 'three';
import type { ArenaMap } from '@asalto/shared';
import { FACETED, GENERATORS, boulder, buildingWindows, type Detail, type Generator } from './generators';
import type { Look } from './looks';
import { seededRandom } from './noise';
import { planet } from './planet';
import { ball, bake, box, cone, cyl } from './shapes';

const UP = new Vector3(0, 1, 0);
const smooth = (color: number, rough = 0.9) => new MeshStandardMaterial({ color, roughness: rough, vertexColors: true });

/** What can be seen over the walls of the worlds of Super GMO. None of it takes part in the rules. */
export class Scenery {
  readonly group = new Group();
  private readonly moving: ((t: number) => void)[] = [];

  constructor(map: ArenaMap, look: Look, sun: Vector3, detail: Detail) {
    const seed = [...map.id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) % 100000; const rand = seededRandom(seed);
    /** A place outside the walls: along them at random, `out` metres away. Turned, its front looks at the arena. */
    const around = (out: number): { x: number; z: number; turn: number } => {
      const [X, Z] = [map.halfX + 1 + out, map.halfZ + 1 + out]; const at = rand() * 4 * (X + Z);
      if (at < 4 * X) { const s = at < 2 * X ? -1 : 1; return { x: (at % (2 * X)) - X, z: s * Z, turn: s < 0 ? 0 : Math.PI }; }
      const rest = at - 4 * X; const s = rest < 2 * Z ? -1 : 1; return { x: s * X, z: (rest % (2 * Z)) - Z, turn: s < 0 ? Math.PI / 2 : -Math.PI / 2 };
    };
    (look.layers ?? []).forEach((l, i) => {
      const material = new MeshStandardMaterial({ color: l.color, roughness: l.rough ?? 0.92, vertexColors: true, flatShading: FACETED.has(l.shape) }); if (l.glow) { material.emissive.set(l.color); material.emissiveIntensity = l.glow; }
      const variants = l.variants ?? 2; const spots = Array.from({ length: detail ? l.count : Math.ceil(l.count * 0.6) }, () => {
        const p = around(l.from + rand() * l.depth); const s = l.size[0] + rand() * (l.size[1] - l.size[0]); const [sx, sy, sz] = l.stretch ?? [1, 1, 1]; const turn = l.facing ? p.turn + (rand() - 0.5) * (l.shape === 'building' ? 0.08 : 0.7) : rand() * Math.PI * 2;
        return new Matrix4().compose(new Vector3(p.x, -(l.sink ?? 0) * s, p.z), new Quaternion().setFromAxisAngle(UP, turn), new Vector3(s * sx, s * sy, s * sz));
      });
      for (let v = 0; v < variants; v++) {
        const mine = spots.filter((_, k) => k % variants === v); const grow = GENERATORS[l.shape] as Generator<unknown>; const from = seed + i * 100 + v;
        this.many(grow(from, detail, l.options ?? {}), material, mine);
        if (l.shape === 'building') this.many(buildingWindows(from, l.options ?? {}), new MeshStandardMaterial({ color: 0xffb45e, emissive: 0xffb45e, emissiveIntensity: 1.1 }), mine);
        if (l.shape === 'trunk') this.crowns(mine, v, seed, detail);
      }
    });
    this.trees(map, seed, detail);
    if (map.id === 'playa') this.shore(map, around);
    if (map.id === 'fabrica') this.hall(map);
    if (map.id === 'espacio') {
      const world = planet({ r: 42, colors: [0x1c4a94, 0x2f6a4a, 0xe8f2ff], air: 0x5aa8ff, sun, detail: 14 }); world.position.set(-60, 14, -150);
      const giant = planet({ r: 14, colors: [0xc88a5a, 0xe8c090, 0x9a5a3a], air: 0xe0a878, bands: 16, sun, detail: 10 }); giant.position.set(110, 50, 90);
      this.group.add(world, giant); this.moving.push((t) => { world.rotation.y = t * 0.004; }); this.dock(map);
    }
    if (map.id === 'alien') { const moon = planet({ r: 14, colors: [0x3f8f8c, 0x9ae0d0, 0xe8fff4], air: 0x5affd0, bands: 9, sun, detail: 10 }); moon.position.set(40, 62, -140); this.group.add(moon); }
  }

  private many(g: BufferGeometry, m: Material, at: readonly Matrix4[]): void { if (!at.length) { g.dispose(); return; } const mesh = new InstancedMesh(g, m, at.length); at.forEach((x, k) => mesh.setMatrixAt(k, x)); mesh.frustumCulled = false; this.group.add(mesh); }
  private readonly leaves = smooth(0x4c8236);
  /** Leaves at the top of the trees outside. */
  private crowns(trunks: readonly Matrix4[], v: number, seed: number, detail: Detail): void {
    const at: Matrix4[] = []; const p = new Vector3(); const q = new Quaternion(); const s = new Vector3(); const rand = seededRandom(seed + v * 17 + 1);
    for (const m of trunks) { m.decompose(p, q, s); for (let k = 0; k < 4; k++) { const a = k * 1.7 + rand(); const r = k ? s.y * 0.17 : 0; const n = s.y * (0.17 + rand() * 0.09); at.push(new Matrix4().compose(new Vector3(p.x + Math.cos(a) * r, s.y * (0.86 + rand() * 0.16), p.z + Math.sin(a) * r), q, new Vector3(n, n * 0.75, n))); } }
    this.many(boulder(seed + v, detail ? 1 : 0, { rough: 0.9, cuts: 0, flat: 0.85 }), this.leaves, at);
  }
  /** The tall trunks inside get their leaves, well above the players. */
  private trees(map: ArenaMap, seed: number, detail: Detail): void {
    const tall = map.blocks.filter((b) => b.finish === 'bark' && b.h > 4); if (!tall.length) return;
    if (map.id === 'playa') { this.palms(tall.map((b) => new Matrix4().makeTranslation(b.x, b.h - 0.1, b.z))); return; }
    this.many(boulder(seed + 5, detail ? 1 : 0, { rough: 0.9, cuts: 0, flat: 0.7 }), this.leaves, tall.flatMap((b, i) => [0, 1, 2].map((k) => { const a = k * 2.1 + i; const n = 2.1 - k * 0.3; return new Matrix4().compose(new Vector3(b.x + Math.cos(a) * k * 0.8, b.h + 0.4 + k * 0.35, b.z + Math.sin(a) * k * 0.8), new Quaternion().setFromAxisAngle(UP, a), new Vector3(n, n, n)); })));
  }
  private palms(at: readonly Matrix4[]): void {
    const frond = (k: number) => { const a = (k / 9) * Math.PI * 2; const c = Math.cos(a); const s = Math.sin(a); return [0, 1, 2].map((j) => { const r = 0.55 + j * 0.85; return box(0.95, 0.05, 0.5 - j * 0.11, j % 2 ? 0x5f9a3c : 0x4c8a34, [c * r, 0.35 - j * j * 0.24, s * r], [0, -a, -0.1 - j * 0.32]); }); };
    this.many(bake(...Array.from({ length: 9 }, (_, k) => frond(k)).flat(), ball(0.16, 1, 0x5a3f28, [0.2, 0, 0.1]), ball(0.16, 1, 0x5a3f28, [-0.15, 0, -0.15])), smooth(0xffffff), at);
  }
  /** Palms outside, and the sea along one side. */
  private shore(map: ArenaMap, around: (out: number) => { x: number; z: number; turn: number }): void {
    const rand = seededRandom(31); const spots = Array.from({ length: 34 }, () => around(1.6 + rand() * 7)).filter((p) => p.z > -map.halfZ - 1.5); const trunk = bake(...Array.from({ length: 7 }, (_, i) => cyl(0.15 - i * 0.008, 0.19 - i * 0.008, 0.95, 7, i % 2 ? 0x8a6a45 : 0x755738, [0, 0.4 + i * 0.86, 0])));
    this.many(trunk, smooth(0xffffff), spots.map((p) => new Matrix4().makeTranslation(p.x, -0.1, p.z))); this.palms(spots.map((p) => new Matrix4().makeTranslation(p.x, 5.9, p.z)));
    const sea = new Mesh(new PlaneGeometry(500, 240).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: 0x1a86a0, roughness: 0.12, metalness: 0.1 })); sea.position.set(0, 0.02, -map.halfZ - 5 - 120); this.group.add(sea); this.moving.push((t) => { sea.position.z = -map.halfZ - 125 + Math.sin(t * 0.5) * 0.8; });
  }
  /** Inside a hall: its walls, the trusses of the roof, lamps and furnaces. */
  private hall(map: ArenaMap): void {
    const X = map.halfX + 6; const Z = map.halfZ + 6; const H = 13; const parts = [box(X * 2, H, 0.6, 0x4a5056, [0, H / 2, -Z]), box(X * 2, H, 0.6, 0x4a5056, [0, H / 2, Z]), box(0.6, H, Z * 2, 0x424950, [-X, H / 2, 0]), box(0.6, H, Z * 2, 0x424950, [X, H / 2, 0]), box(X * 2, 0.4, Z * 2, 0x23282d, [0, H + 1.2, 0])];
    const lamps: BufferGeometry[] = [];
    for (let i = -3; i <= 3; i++) { const x = i * (map.halfX / 3.2); parts.push(box(0.35, 0.35, Z * 2, 0xd8a020, [x, H, 0]), box(0.25, 0.25, Z * 2, 0x59636c, [x, H - 1.3, 0])); for (let k = -7; k < 7; k++) parts.push(box(0.12, 0.12, 2.4, 0x59636c, [x, H - 0.65, (k + 0.5) * (Z / 7)], [k % 2 ? 0.5 : -0.5, 0, 0])); for (const z of [-9, 0, 9]) lamps.push(box(1.8, 0.14, 0.5, 0xffffff, [x, H - 1.6, z])); }
    for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) { parts.push(cyl(1.5, 1.8, 9, 12, 0x55708a, [i * 9, 4.5, s * (map.halfZ + 3.6)]), cyl(0.35, 0.35, H, 8, 0xa8552e, [i * 9 + 3.4, H / 2, s * (map.halfZ + 4.2)])); lamps.push(box(1.1, 0.5, 0.2, 0xff9a40, [i * 9, 6, s * (map.halfZ + 1.95)])); }
    // The roof lets the lamps through: it must not shade the light that stands for them.
    this.group.add(new Mesh(bake(...parts), smooth(0xffffff, 0.75)), new Mesh(bake(...lamps), new MeshStandardMaterial({ vertexColors: true, emissive: 0xffd9a0, emissiveIntensity: 1.6 })));
  }
  /** The rest of the station, and what floats around it. */
  private dock(map: ArenaMap): void {
    const X = map.halfX + 1; const Z = map.halfZ + 1; const parts = [box(X * 2, 1.2, Z * 2, 0x39425a, [0, -0.7, 0])]; const lights: BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      for (let i = -2; i <= 2; i++) { parts.push(box(0.8, 0.5, 9, 0x55607c, [i * 9, -0.6, s * (Z + 4)]), box(7, 0.12, 4.6, 0x1c2a58, [i * 9, 1.2, s * (Z + 11)], [s * 0.5, 0, 0]), box(7.2, 0.08, 0.2, 0xc8a04a, [i * 9, 1.25, s * (Z + 11)], [s * 0.5, 0, 0])); lights.push(box(0.3, 0.3, 0.3, 0xffffff, [i * 9, 0, s * (Z + 8.4)])); }
      parts.push(cyl(3, 3, 12, 16, 0x8f9cb8, [s * (X + 9), 1, 0], [0, 0, Math.PI / 2]), cone(3, 3, 16, 0xc8a04a, [s * (X + 16.5), 1, 0], [0, 0, -s * Math.PI / 2]), cyl(0.2, 0.2, 14, 6, 0x8f9cb8, [s * (X + 9), 8, 0])); lights.push(ball(0.35, 1, 0xffffff, [s * (X + 9), 15, 0]));
    }
    this.group.add(new Mesh(bake(...parts), smooth(0xffffff, 0.45)), new Mesh(bake(...lights), new MeshStandardMaterial({ color: 0x4ab8ff, emissive: 0x4ab8ff, emissiveIntensity: 2 })));
    const rand = seededRandom(77); const rocks = Array.from({ length: 40 }, () => { const a = rand() * Math.PI * 2; const r = 50 + rand() * 60; const s = 0.8 + rand() ** 3 * 5; return new Matrix4().compose(new Vector3(Math.cos(a) * r, -14 + rand() * 40, Math.sin(a) * r), new Quaternion().setFromAxisAngle(new Vector3(rand(), rand(), rand()).normalize(), rand() * 6), new Vector3(s, s, s)); });
    this.many(boulder(9, 1, { rough: 0.5, cuts: 4, craters: 5 }), smooth(0x8a8290), rocks);
  }

  update(t: number): void { for (const f of this.moving) f(t); }
}
