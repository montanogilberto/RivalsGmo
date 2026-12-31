import { BODY, fits, type ArenaMap, type Vec } from '@asalto/shared';

const CELL = 0.7;
/** Where bots can walk: a grid over the floor, searched breadth first. */
export class Nav {
  private readonly w: number;
  private readonly h: number;
  private readonly open: Uint8Array;
  /** Cells with nothing solid anywhere near: there is no need to look at the blocks. */
  private readonly wide: Uint8Array;
  private readonly map: ArenaMap;
  constructor(map: ArenaMap) {
    this.map = map;
    this.w = Math.floor((map.halfX * 2) / CELL); this.h = Math.floor((map.halfZ * 2) / CELL);
    this.open = new Uint8Array(this.w * this.h);
    for (let i = 0; i < this.open.length; i++) { const p = this.at(i); this.open[i] = this.free(p.x, p.z) ? 1 : 0; }
    this.wide = new Uint8Array(this.open.length); const reach = CELL / 2 + BODY.radius + 0.01;
    for (let i = 0; i < this.wide.length; i++) { const p = this.at(i); this.wide[i] = Math.abs(p.x) < map.halfX - reach && Math.abs(p.z) < map.halfZ - reach && !map.blocks.some((b) => Math.abs(p.x - b.x) < b.w / 2 + reach && Math.abs(p.z - b.z) < b.d / 2 + reach) ? 1 : 0; }
  }
  private at(i: number): { x: number; z: number } { return { x: ((i % this.w) + 0.5) * CELL - this.map.halfX, z: (Math.floor(i / this.w) + 0.5) * CELL - this.map.halfZ }; }
  private free(x: number, z: number): boolean {
    const r = BODY.radius;
    return Math.abs(x) < this.map.halfX - r && Math.abs(z) < this.map.halfZ - r && fits(x, 0, z, BODY.stand, this.map.blocks);
  }
  private cell(p: { x: number; z: number }): number {
    const cx = Math.min(this.w - 1, Math.max(0, Math.floor((p.x + this.map.halfX) / CELL))); const cz = Math.min(this.h - 1, Math.max(0, Math.floor((p.z + this.map.halfZ) / CELL)));
    if (this.open[cz * this.w + cx]) return cz * this.w + cx;
    let best = -1; let near = Infinity;
    for (let i = 0; i < this.open.length; i++) if (this.open[i]) { const q = this.at(i); const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2; if (d < near) { near = d; best = i; } }
    return best;
  }
  /** Straight walk without bumping into anything. */
  clear(a: { x: number; z: number }, b: { x: number; z: number }): boolean {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.3);
    for (let i = 1; i <= n; i++) {
      const x = a.x + ((b.x - a.x) * i) / n; const z = a.z + ((b.z - a.z) * i) / n;
      if (!this.wide[Math.floor((z + this.map.halfZ) / CELL) * this.w + Math.floor((x + this.map.halfX) / CELL)] && !this.free(x, z)) return false;
    }
    return true;
  }
  /** Corners to walk through, the last one next to `to`. */
  path(from: Vec, to: { x: number; z: number }): { x: number; z: number }[] {
    const start = this.cell(from); const goal = this.cell(to);
    const back = new Int32Array(this.open.length).fill(-1); back[goal] = goal;
    const queue = [goal];
    for (let q = 0; q < queue.length && back[start] === -1; q++) {
      const i = queue[q]!; const x = i % this.w;
      for (const j of [x > 0 ? i - 1 : -1, x < this.w - 1 ? i + 1 : -1, i - this.w, i + this.w]) if (j >= 0 && j < this.open.length && this.open[j] && back[j] === -1) { back[j] = i; queue.push(j); }
    }
    if (back[start] === -1) return [];
    const cells = []; for (let i = start; i !== goal; i = back[i]!) cells.push(this.at(i)); cells.push(this.at(goal));
    const out: { x: number; z: number }[] = []; let here: { x: number; z: number } = from;
    for (let i = 0; i < cells.length;) { let k = i; while (k + 1 < cells.length && this.clear(here, cells[k + 1]!)) k++; here = cells[k]!; out.push(here); i = k + 1; }
    return out;
  }
  randomSpot(): { x: number; z: number } { let i = 0; do i = Math.floor(Math.random() * this.open.length); while (!this.open[i]); return this.at(i); }
}
