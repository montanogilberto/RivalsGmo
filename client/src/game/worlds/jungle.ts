import { Color, DoubleSide, Euler, Group, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3, type BufferGeometry, type Material } from 'three';
import type { ArenaMap } from '@asalto/shared';
import { fallenLeaves, fern, foliageMaterial, grassTuft, leafBall } from './foliage';
import { foliagePixels } from './foliageAtlas';
import { boulder, root, trunk, vine, type Detail } from './generators';
import { seededRandom } from './noise';

const SECTORS = 8;
interface Plant { at: Matrix4; tint?: Color }
/** Share of the plants for each quality. */
const PLENTY = [0.45, 0.75, 1] as const;

/**
 * The forest of the jungle of Super GMO (`rendering/client/src/worlds/jungle.ts`), around and inside an arena instead of along a path.
 * Inside there are only low plants: nobody can hide in something that others, with a lower quality, do not see.
 */
export class Jungle {
  readonly group = new Group();
  private readonly leafy: MeshLambertMaterial;

  constructor(map: ArenaMap, level: Detail) {
    const rand = seededRandom(4217); const many = PLENTY[level]; const detail: Detail = level ? 1 : 0; this.leafy = foliageMaterial(foliagePixels(level ? 512 : 256), level ? 512 : 256, true);
    const { halfX: X, halfZ: Z } = map; const solid = map.blocks.filter((b) => !b.hidden);
    const put = (x: number, y: number, z: number, sx: number, sy = sx, sz = sx, q = new Quaternion().setFromEuler(new Euler(0, rand() * Math.PI * 2, 0))) => new Matrix4().compose(new Vector3(x, y, z), q, new Vector3(sx, sy, sz));
    const green = (h: number, dh: number, s: number, ds: number, l: number, dl: number) => new Color().setHSL(h + rand() * dh, s + rand() * ds, l + rand() * dl);
    /** Outside the limits, `out` metres away from them. */
    const around = (out: number) => { const [x, z] = [X + out, Z + out]; const at = rand() * (x + z); const s = rand() < 0.5 ? -1 : 1; return at < x ? { x: (rand() * 2 - 1) * x, z: s * z } : { x: s * x, z: (rand() * 2 - 1) * z }; };
    const list = <T>(n: number, make: () => T): T[] => Array.from({ length: Math.round(n * many) }, make);
    const inBlock = (x: number, z: number, gap: number) => solid.some((b) => Math.abs(x - b.x) < b.w / 2 + gap && Math.abs(z - b.z) < b.d / 2 + gap);
    const inside = (gap: number) => { let x = 0; let z = 0; do { x = (rand() * 2 - 1) * (X + 1); z = (rand() * 2 - 1) * (Z + 1); } while (inBlock(x, z, gap)); return { x, z }; };

    // Trees: the ones of the arena, whose trunks are blocks, and the forest around it.
    const crowns: Plant[] = []; const shade: Plant[] = [];
    const crown = (into: Plant[], top: Vector3, s: number, whole = true) => {
      const tint = green(0.24, 0.07, 0.5, 0.14, 0.3, 0.09); into.push({ at: put(top.x, top.y, top.z, s, s * 0.75), tint }); if (!whole) return;
      into.push({ at: put(top.x + rand() * 2.4 - 1.2, top.y + s * 0.5, top.z + rand() * 2 - 1, s * 0.7, s * 0.6), tint: tint.clone().multiplyScalar(1.15) });
    };
    const hearts: Plant[] = []; const heart = (top: Vector3, s: number) => hearts.push({ at: put(top.x, top.y, top.z, s * 0.62, s * 0.42) });
    for (const b of solid) if (b.look === 'trunk') { const top = new Vector3(b.x, b.h + 0.5, b.z); const s = 3.9 + rand() * 0.9; crown(shade, top, s); heart(top, s); }
    const trunks: Matrix4[] = []; const vines: Matrix4[] = [];
    for (const { x, z } of list(330, () => around(1.6 + rand() ** 1.5 * 24))) {
      const h = 7.5 + rand() * 7; const thick = 0.8 + rand() ** 2 * 0.9; const lean = new Quaternion().setFromEuler(new Euler((rand() - 0.5) * 0.16, rand() * 6, (rand() - 0.5) * 0.16));
      const top = new Vector3(0, h - 0.3, 0).applyQuaternion(lean).add(new Vector3(x, 0, z)); const s = 2.9 + rand() * 1.9;
      trunks.push(put(x, -0.3, z, thick * 9, h + 0.3, thick * 9, lean)); crown(crowns, top, s, Math.max(Math.abs(x) - X, Math.abs(z) - Z) < 9); heart(top, s); if (rand() < 0.4) vines.push(put(top.x + rand() * 2.4 - 1.2, top.y - 0.2, top.z + rand() * 1.6 - 0.8, h * (0.35 + rand() * 0.4)));
    }
    // What closes the view behind the last trunks: big masses of leaves on the ground, already half lost in the haze.
    const far: Plant[] = []; const ring = Math.round(150 * (0.6 + many * 0.4)); for (let i = 0; i < ring; i++) { const { x, z } = around(23 + rand() * 11); const s = 4.5 + rand() * 3; far.push({ at: put(x, 0.6, z, s, s * 0.85), tint: green(0.27, 0.06, 0.35, 0.1, 0.2, 0.06) }); hearts.push({ at: put(x, 0.4, z, s * 0.72, s * 0.6) }); }
    const bark = new MeshLambertMaterial({ color: 0x634a33, vertexColors: true }); const stone = new MeshLambertMaterial({ color: 0x6f7a6c, vertexColors: true });
    for (let v = 0; v < 3; v++) this.many(trunk(31 + v, detail, { thick: 0.031, roots: 4 + v, spread: 2.6 }), bark, trunks.filter((_, i) => i % 3 === v).map((at) => ({ at })));
    this.many(boulder(5, 0, { rough: 0.5, cuts: 0, flat: 1 }), new MeshLambertMaterial({ color: 0x2b4d28, vertexColors: true }), hearts); // so the sky does not show through
    const ball = leafBall(level ? 34 : 22, level ? 1.05 : 1.25, false, rand); this.many(ball, this.leafy, crowns); this.many(leafBall(18, 1.5, true, rand), this.leafy, far); this.many(ball.clone(), this.leafy, shade, true);
    this.many(vine(9, detail, {}), new MeshLambertMaterial({ color: 0x4d6b2c, vertexColors: true, side: DoubleSide }), vines.map((at) => ({ at })));

    // Undergrowth at the edge: this is what tells people that the arena ends there.
    const ferns: Plant[] = []; const bushes: Plant[] = [];
    for (const { x, z } of list(900, () => around(0.5 + rand() ** 1.6 * 9))) {
      const s = 0.85 + rand() * 1; const tint = green(0.23, 0.08, 0.6, 0.15, 0.22, 0.09); if (rand() < 0.45) bushes.push({ at: put(x, -0.05, z, s, s * 0.9), tint }); else ferns.push({ at: put(x, -0.05, z, s * 1.15, s, s * 1.15), tint });
    }
    // At the foot of what is solid, no higher than a shin.
    for (const b of solid) if (b.y === 0 && b.h > 1) for (let k = 0; k < 4 * many; k++) {
      const side = rand() < 0.5; const s = rand() < 0.5 ? -1 : 1; const x = b.x + (side ? s * (b.w / 2 + 0.2) : (rand() - 0.5) * b.w); const z = b.z + (side ? (rand() - 0.5) * b.d : s * (b.d / 2 + 0.2));
      if (!inBlock(x, z, 0.05)) ferns.push({ at: put(x, -0.03, z, 0.42 + rand() * 0.2, 0.3 + rand() * 0.18), tint: green(0.23, 0.08, 0.6, 0.15, 0.24, 0.09) });
    }
    this.many(fern(level ? 9 : 6, rand), this.leafy, ferns); this.many(leafBall(level ? 20 : 14, 0.95, true, rand), this.leafy, bushes);
    const rocks = list(70, () => { const p = around(1 + rand() * 6); const s = 0.4 + rand() * 0.9; return { at: put(p.x, s * 0.2, p.z, s) }; });
    this.many(boulder(17, detail, { rough: 0.45, cuts: 7, flat: 0.75 }), stone, rocks); this.many(root(3, detail, { thick: 0.1 }), bark, list(80, () => { const p = around(0.6 + rand() * 5); return { at: put(p.x, 0, p.z, 0.8 + rand() * 1.2) }; }));

    // On the ground: the grass grows in patches and leaves the ways through trodden.
    this.many(grassTuft(rand), this.leafy, list(4200, () => { const p = inside(0.05); const s = 0.15 + rand() * 0.17; return { at: put(p.x, -0.02, p.z, s * 1.4, s), tint: green(0.22, 0.06, 0.6, 0, 0.23, 0.09) }; }));
    this.many(fallenLeaves(6, rand), this.leafy, list(420, () => { const p = inside(0.6); return { at: put(p.x, 0, p.z, 1), tint: green(0.05, 0.09, 0.65, 0, 0.18, 0.12) }; }));
  }

  private many(g: BufferGeometry, m: Material, plants: readonly Plant[], shadow = false): void {
    // By sectors, so that what is behind the camera is not drawn; the nearest to the arena first, because they hide the rest.
    const sectors: { p: Plant; far: number }[][] = Array.from({ length: SECTORS }, () => []);
    for (const p of plants) { const [x, z] = [p.at.elements[12]!, p.at.elements[14]!]; sectors[Math.floor((Math.atan2(z, x) / (Math.PI * 2) + 0.5) * SECTORS) % SECTORS]!.push({ p, far: x * x + z * z }); }
    for (const list of sectors) {
      if (!list.length) continue; list.sort((a, b) => a.far - b.far); const mesh = new InstancedMesh(g, m, list.length); list.forEach(({ p }, i) => { mesh.setMatrixAt(i, p.at); if (p.tint) mesh.setColorAt(i, p.tint); });
      mesh.castShadow = shadow; mesh.receiveShadow = !shadow; mesh.computeBoundingSphere(); this.group.add(mesh);
    }
  }
  dispose(): void { this.leafy.map?.dispose(); }
}
