import { BoxGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, RGBAFormat, type BufferGeometry, type Texture } from 'three';
import type { Finish } from '@asalto/shared';
import { paintPixels, type Painted, type SurfaceKind } from './textures';

const KIND: Record<Finish, { kind: SurfaceKind; metres: number; relief: number; metal: number }> = {
  concrete: { kind: 'concrete', metres: 4, relief: 0.8, metal: 0 }, metal: { kind: 'metal', metres: 2.6, relief: 0.7, metal: 0.35 }, wood: { kind: 'wood', metres: 1.6, relief: 0.9, metal: 0 },
  stone: { kind: 'stone', metres: 3, relief: 0.9, metal: 0 }, sand: { kind: 'sand', metres: 5, relief: 0.5, metal: 0 }, plaster: { kind: 'dirt', metres: 5, relief: 0.25, metal: 0 },
  dirt: { kind: 'dirt', metres: 3.7, relief: 0.8, metal: 0 }, grass: { kind: 'grass', metres: 2.8, relief: 0.8, metal: 0 }, bark: { kind: 'bark', metres: 1.8, relief: 1, metal: 0 }, snow: { kind: 'snow', metres: 5.5, relief: 0.6, metal: 0 },
  ice: { kind: 'ice', metres: 3.3, relief: 0.8, metal: 0 }, asphalt: { kind: 'asphalt', metres: 5.9, relief: 0.7, metal: 0 }, coral: { kind: 'coral', metres: 1, relief: 1, metal: 0 }, flesh: { kind: 'flesh', metres: 2.6, relief: 1, metal: 0 },
  lava: { kind: 'lava', metres: 5, relief: 0.9, metal: 0 }, glow: { kind: 'ice', metres: 1.6, relief: 0.6, metal: 0 },
};
const painted = new Map<string, Uint8Array>();
/** Average of the brightness map; the colours of the materials make up for it. */
const MEAN = 0.62;

/** Paints in the background, so the loading screen keeps moving. */
export async function loadSurfaces(size: number, finishes: readonly Finish[]): Promise<void> {
  await Promise.all([...new Set(finishes.map((f) => KIND[f].kind))].filter((k) => !painted.has(k + size)).map((kind) => new Promise<void>((resolve) => {
    const worker = new Worker(new URL('./textures.worker.ts', import.meta.url), { type: 'module' });
    const done = () => { worker.terminate(); resolve(); };
    worker.onmessage = (e: MessageEvent<Painted>) => { painted.set(kind + size, e.data.main); done(); };
    worker.onerror = done; // `make` then paints it itself, at the cost of a pause
    worker.postMessage({ kind, size, more: false });
  })));
}

export class Materials {
  private readonly textures = new Map<SurfaceKind, { map: Texture; normal: Texture; rough: Texture; cracks?: Texture }>();
  private readonly made = new Map<string, MeshStandardMaterial>();
  private readonly size: number; private readonly anisotropy: number;
  constructor(size: number, anisotropy: number) { this.size = size; this.anisotropy = anisotropy; }

  private set(kind: SurfaceKind) {
    let t = this.textures.get(kind); if (t) return t;
    const n = this.size; const src = painted.get(kind + n) ?? paintPixels(kind, n).main;
    const [map, normal, rough] = [new Uint8Array(n * n * 4), new Uint8Array(n * n * 4), new Uint8Array(n * n * 4)];
    for (let i = 0; i < n * n * 4; i += 4) {
      const v = Math.min(255, Math.max(0, (MEAN + (src[i + 3]! / 255 - 0.5) * 0.85) * 255));
      map.set([v, v, v, 255], i);
      const x = src[i]! / 127.5 - 1; const y = src[i + 1]! / 127.5 - 1;
      normal.set([src[i]!, src[i + 1]!, (Math.sqrt(Math.max(0, 1 - x * x - y * y)) * 0.5 + 0.5) * 255, 255], i);
      rough.set([255, src[i + 2]!, 255, 255], i);
    }
    const make = (data: Uint8Array<ArrayBuffer>) => { const x = new DataTexture(data, n, n, RGBAFormat); x.wrapS = x.wrapT = RepeatWrapping; x.magFilter = LinearFilter; x.minFilter = LinearMipmapLinearFilter; x.generateMipmaps = true; x.anisotropy = this.anisotropy; x.needsUpdate = true; return x; };
    t = { map: make(map), normal: make(normal), rough: make(rough) };
    // Molten rock is the darkest tone of its texture, and what shines.
    if (kind === 'lava') { const hot = new Uint8Array(n * n * 4); for (let i = 0; i < n * n * 4; i += 4) { const v = Math.min(255, Math.max(0, (0.3 - src[i + 3]! / 255) * 5 * 255)); hot.set([v, v, v, 255], i); } t.cracks = make(hot); } this.textures.set(kind, t); return t;
  }
  get(finish: Finish, color: number): MeshStandardMaterial {
    const key = finish + color; let m = this.made.get(key); if (m) return m;
    const k = KIND[finish]; const t = this.set(k.kind);
    m = new MeshStandardMaterial({ color, map: t.map, normalMap: t.normal, roughnessMap: t.rough, metalness: k.metal, vertexColors: true });
    m.color.multiplyScalar(1 / MEAN);
    if (t.cracks) { m.emissive.set(0xff5a12); m.emissiveMap = t.cracks; m.emissiveIntensity = 2.2; } else if (finish === 'glow') { m.emissive.set(color); m.emissiveIntensity = 0.8; m.emissiveMap = t.map; }
    m.normalScale.setScalar(k.relief); this.made.set(key, m); return m;
  }
  dispose(): void { for (const m of this.made.values()) m.dispose(); for (const t of this.textures.values()) { t.map.dispose(); t.normal.dispose(); t.rough.dispose(); t.cracks?.dispose(); } }
}

/** A box whose texture keeps its size in metres, darker towards its foot, where less sky reaches it. */
export function solidBox(finish: Finish, w: number, h: number, d: number, x: number, y: number, z: number): BufferGeometry {
  const g = new BoxGeometry(w, h, d, 1, Math.max(1, Math.round(h / 0.8)), 1); g.translate(x, y + h / 2, z);
  const pos = g.getAttribute('position'); const nor = g.getAttribute('normal'); const uv = g.getAttribute('uv'); const m = KIND[finish].metres;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const [px, py, pz] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    if (Math.abs(nor.getY(i)) > 0.5) uv.setXY(i, px / m, pz / m); else if (Math.abs(nor.getX(i)) > 0.5) uv.setXY(i, pz / m, py / m); else uv.setXY(i, px / m, py / m);
    const k = nor.getY(i) > 0.5 ? 1 : nor.getY(i) < -0.5 ? 0.45 : 0.55 + 0.45 * Math.min(1, py / 1.6); colors.set([k, k, k], i * 3);
  }
  g.setAttribute('color', new (pos.constructor as typeof import('three').BufferAttribute)(colors, 3));
  return g;
}
