import {
  BoxGeometry, BufferAttribute, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Fog, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, PMREMGenerator, Scene, SRGBColorSpace, Vector3,
  type BufferGeometry, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TEAMS, type ArenaMap, type Block, type Finish, type MapId } from '@asalto/shared';
import { Materials, loadSurfaces, solidBox } from './materials';
import type { SkyConfig } from './sky/config';
import { Sky } from './sky/sky';

interface Mood { sun: { height: number; side: number; color: number; strength: number }; sky: SkyConfig; haze: number; fog: [number, number]; above: number; below: number; fill: number; outside: { finish: Finish; color: number } }
const MOODS: Readonly<Record<MapId, Mood>> = {
  astillero: {
    sun: { height: 38, side: 35, color: 0xfff0d8, strength: 3.6 }, haze: 0xa9c3cf, fog: [30, 150], above: 0xbfdcf0, below: 0x6f6a5e, fill: 1.1, outside: { finish: 'concrete', color: 0x6f7a7c },
    sky: { air: { rayleigh: [1, 1, 1], mie: 2 }, brightness: 0.42, clouds: { cover: 0.52, color: 0xffffff }, disc: { color: 0xfff4dd, size: 1.4 } },
  },
  cantera: {
    sun: { height: 24, side: -50, color: 0xffc98a, strength: 4 }, haze: 0xe8b98a, fog: [28, 140], above: 0xf3cfae, below: 0x9a6a44, fill: 1.05, outside: { finish: 'sand', color: 0xcb9a62 },
    sky: { air: { rayleigh: [1, 0.95, 0.9], mie: 4, soot: [0, 0.25, 0.7] }, brightness: 0.4, clouds: { cover: 0.4, color: 0xffe3c4 }, disc: { color: 0xffd7a0, size: 1.8 } },
  },
};
const FLAG_COLORS = ['#e6338b', '#ffb020', '#1fc8a5', '#7b4be0', '#ff5a3c', '#2f8fe8'];

/** Papel picado: sheets of tissue paper with a pattern cut by hand. Drawn once, with a hole where the paper is gone. */
function papelPicado(): CanvasTexture {
  const c = document.createElement('canvas'); const s = 128; c.width = s * FLAG_COLORS.length; c.height = s; const g = c.getContext('2d')!;
  FLAG_COLORS.forEach((color, i) => {
    g.save(); g.translate(i * s, 0); g.fillStyle = color; g.fillRect(4, 0, s - 8, s - 18);
    for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(14 + k * 20, s - 18, 10, 0, Math.PI); g.fill(); }
    g.globalCompositeOperation = 'destination-out';
    const hole = (x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
    const petals = 5 + (i % 4);
    for (let k = 0; k < petals; k++) { const a = (k / petals) * Math.PI * 2; g.beginPath(); g.ellipse(64 + Math.cos(a) * 21, 54 + Math.sin(a) * 21, 12, 5, a, 0, Math.PI * 2); g.fill(); }
    hole(64, 54, 6); for (let k = 0; k < 8; k++) { hole(16 + k * 13.7, 12, 3.4); hole(16 + k * 13.7, 98, 3.4); }
    for (const y of [32, 54, 76]) { hole(18, y, 5); hole(110, y, 5); }
    g.restore();
  });
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}

/** Everything of the arena that does not take part in the rules: they only know the blocks. */
export class Arena {
  readonly scene = new Scene();
  readonly sun: DirectionalLight;
  readonly environment: WebGLRenderTarget;
  private readonly sky: Sky; private readonly materials: Materials; private readonly flags: Mesh | null;

  static async load(map: ArenaMap, size: number): Promise<void> { await loadSurfaces(size, [map.floor.finish, MOODS[map.id].outside.finish, ...map.blocks.map((b) => b.finish)]); }

  constructor(renderer: WebGLRenderer, map: ArenaMap, o: { textures: number; shadows: number }) {
    const mood = MOODS[map.id]; const { scene } = this;
    this.materials = new Materials(o.textures, renderer.capabilities.getMaxAnisotropy());
    const dir = new Vector3().setFromSphericalCoords(1, MathUtils.degToRad(90 - mood.sun.height), MathUtils.degToRad(mood.sun.side));
    this.sky = new Sky(mood.sky, dir, new Color(mood.sun.color), true); this.sky.mesh.scale.setScalar(600); /* after everything solid, so its clouds are only computed where they can be seen */ this.sky.mesh.renderOrder = 10; scene.add(this.sky.mesh);
    scene.fog = new Fog(mood.haze, ...mood.fog);

    // The sky is photographed once, for the reflections and the light of the shade.
    const studio = new Scene(); const mirror = new Sky(mood.sky, dir, new Color(mood.sun.color), false, true); mirror.mesh.scale.setScalar(50);
    const bounce = new Mesh(new CircleGeometry(60, 24), new MeshBasicMaterial({ color: mood.below })); bounce.rotation.x = -Math.PI / 2; bounce.position.y = -2; studio.add(mirror.mesh, bounce);
    const pmrem = new PMREMGenerator(renderer); this.environment = pmrem.fromScene(studio, 0, 0.1, 100); pmrem.dispose(); mirror.dispose(); bounce.geometry.dispose(); bounce.material.dispose();
    scene.environment = this.environment.texture; scene.environmentIntensity = 0.55;

    this.sun = new DirectionalLight(mood.sun.color, mood.sun.strength); this.sun.position.copy(dir).multiplyScalar(60);
    if (o.shadows > 0) {
      this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(o.shadows); const r = Math.hypot(map.halfX, map.halfZ) + 1;
      Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 5, far: 130 }); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04;
    }
    scene.add(this.sun, this.sun.target, new HemisphereLight(mood.above, mood.below, mood.fill));

    const parts = new Map<string, { finish: Finish; color: number; geometry: BufferGeometry[] }>();
    const put = (finish: Finish, color: number, w: number, h: number, d: number, x: number, y: number, z: number) => {
      const key = finish + color; let p = parts.get(key); if (!p) parts.set(key, p = { finish, color, geometry: [] }); p.geometry.push(solidBox(finish, w, h, d, x, y, z));
    };
    const glow: BufferGeometry[][] = [[], []];
    for (const b of map.blocks) { put(b.finish, b.color, b.w, b.h, b.d, b.x, b.y, b.z); this.dress(b, put, glow); }
    this.surroundings(map, put);
    for (const p of parts.values()) {
      const mesh = new Mesh(mergeGeometries(p.geometry), this.materials.get(p.finish, p.color)); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh); p.geometry.forEach((g) => g.dispose());
    }
    glow.forEach((list, team) => { if (!list.length) return; const color = TEAMS[team]!.color; scene.add(new Mesh(mergeGeometries(list), new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.5 }))); });

    const floor = (finish: Finish, color: number, w: number, d: number, y: number) => {
      const g = new PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); const uv = g.getAttribute('uv'); const p = g.getAttribute('position'); for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 4.5, p.getZ(i) / 4.5);
      g.setAttribute('color', new BufferAttribute(new Float32Array(uv.count * 3).fill(1), 3)); const m = new Mesh(g, this.materials.get(finish, color)); m.receiveShadow = true; scene.add(m);
    };
    floor(map.floor.finish, map.floor.color, map.halfX * 2, map.halfZ * 2, 0); floor(mood.outside.finish, mood.outside.color, 500, 500, -0.06);
    this.markings(map);
    this.flags = this.hang(map);
  }

  /** Small relief that makes a block look like what it is. Never sticks out enough to mislead about its size. */
  private dress(b: Block, put: (f: Finish, c: number, w: number, h: number, d: number, x: number, y: number, z: number) => void, glow: BufferGeometry[][]): void {
    const t = 0.05;
    if (b.finish === 'metal' && b.h > 2) { // container: ribs and frame
      const n = Math.round(b.w / 0.42); for (let i = 1; i < n; i++) put('metal', b.color, 0.16, b.h - 0.4, b.d + t, b.x - b.w / 2 + (i * b.w) / n, b.y + 0.2, b.z);
      const m = Math.round(b.d / 0.42); for (let i = 1; i < m; i++) put('metal', b.color, b.w + t, b.h - 0.4, 0.16, b.x, b.y + 0.2, b.z - b.d / 2 + (i * b.d) / m);
      const dark = new Color(b.color).multiplyScalar(0.55).getHex();
      for (const y of [b.y, b.y + b.h - 0.16]) put('metal', dark, b.w + t * 1.6, 0.16, b.d + t * 1.6, b.x, y, b.z);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) put('metal', dark, 0.16, b.h, 0.16, b.x + sx * (b.w / 2 - 0.05), b.y, b.z + sz * (b.d / 2 - 0.05));
    } else if (b.finish === 'wood') { // crate: boards around every edge
      const c = 0x7d5a34; const e = 0.13;
      for (const y of [b.y, b.y + b.h - e]) { put('wood', c, b.w + t, e, e, b.x, y, b.z - b.d / 2 + e / 2 - t / 2); put('wood', c, b.w + t, e, e, b.x, y, b.z + b.d / 2 - e / 2 + t / 2); put('wood', c, e, e, b.d + t, b.x - b.w / 2 + e / 2 - t / 2, y, b.z); put('wood', c, e, e, b.d + t, b.x + b.w / 2 - e / 2 + t / 2, y, b.z); }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) put('wood', c, e, b.h, e, b.x + sx * (b.w / 2 - e / 2 + t / 2), b.y, b.z + sz * (b.d / 2 - e / 2 + t / 2));
    } else if ((b.finish === 'plaster' || b.finish === 'concrete') && b.h > 2 && b.h < 4 && b.y === 0) { // walls: plinth and coping
      const dark = new Color(b.color).multiplyScalar(0.6).getHex(); put(b.finish, dark, b.w + t, 0.35, b.d + t, b.x, 0, b.z); put(b.finish, dark, b.w + t * 2, 0.14, b.d + t * 2, b.x, b.h - 0.13, b.z);
    }
    if (b.trim) { const g = new BoxGeometry(b.w + t, 0.1, b.d + t); g.translate(b.x, b.y + Math.min(b.h - 0.35, 1.9), b.z); glow[b.x > 0.1 ? 1 : 0]!.push(g); }
  }

  /** What can be seen over the walls. */
  private surroundings(map: ArenaMap, put: (f: Finish, c: number, w: number, h: number, d: number, x: number, y: number, z: number) => void): void {
    const X = map.halfX; const Z = map.halfZ;
    if (map.id === 'astillero') {
      for (const [x, z, s] of [[-18, -Z - 16, 1], [20, -Z - 24, 1.2], [6, Z + 22, 1]] as const) { // gantry cranes
        const c = 0xc65a2e; for (const [a, b] of [[-5, -3], [5, -3], [-5, 3], [5, 3]] as const) put('metal', c, 0.9 * s, 17 * s, 0.9 * s, x + a * s, 0, z + b * s);
        put('metal', c, 30 * s, 1.4 * s, 1.6 * s, x + 5 * s, 17 * s, z); put('metal', 0xe5dcc5, 3 * s, 2.2 * s, 2.6 * s, x + 6 * s, 14.6 * s, z); put('metal', c, 0.9 * s, 8 * s, 0.9 * s, x, 18 * s, z);
      }
      const colors = [0x9c4a2f, 0x2c6e78, 0xb98a2e, 0x4c5a7a]; for (let i = 0; i < 16; i++) { const side = i % 2 ? 1 : -1; put('metal', colors[i % 4]!, 7, 2.7 * (1 + (i % 3)), 2.8, -30 + i * 4.2, 0, side * (Z + 5 + (i % 4) * 3)); }
    } else {
      for (let i = 0; i < 18; i++) { // mesas in the distance
        const a = (i / 18) * Math.PI * 2; const r = 75 + ((i * 37) % 30); const w = 18 + ((i * 13) % 16); const h = 9 + ((i * 29) % 15);
        put('stone', 0xb5703f, w, h, w * 0.7, Math.cos(a) * r, 0, Math.sin(a) * r); put('stone', 0xc98a52, w * 0.7, h * 0.35, w * 0.5, Math.cos(a) * r, h, Math.sin(a) * r);
      }
      const colors = [0xc8744a, 0x3a6ea5, 0xe6d2ab, 0xb8566a]; for (let i = 0; i < 14; i++) { const side = i % 2 ? 1 : -1; put('plaster', colors[i % 4]!, 6.5, 6 + (i % 3) * 1.6, 6, -X + i * 3.6, 0, side * (Z + 5.5)); put('plaster', 0x4a3324, 1.1, 1.5, 6.1, -X + i * 3.6, 4 + (i % 3), side * (Z + 5.5)); }
    }
  }

  /** Paint on the floor: the half-way line and the home of each team. */
  private markings(map: ArenaMap): void {
    const add = (g: BufferGeometry, color: number, opacity: number, x: number, z: number) => { g.rotateX(-Math.PI / 2); g.translate(x, 0.012, z); const m = new Mesh(g, new MeshStandardMaterial({ color, transparent: true, opacity, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.receiveShadow = true; this.scene.add(m); };
    for (const team of [0, 1]) { const s = team ? 1 : -1; for (let i = 0; i < 3; i++) add(new PlaneGeometry(0.28, 15 - i * 3), TEAMS[team]!.color, 0.6 - i * 0.15, s * (map.halfX - 4.1 + i * 0.55), 0); }
    for (const s of [-1, 1]) add(new PlaneGeometry(0.16, map.halfZ - 3.4), 0xffffff, 0.35, 0, s * (map.halfZ / 2 + 1.5));
  }

  private hang(map: ArenaMap): Mesh {
    const list: BufferGeometry[] = []; const size = 0.62; const n = FLAG_COLORS.length; const ropes: BufferGeometry[] = [];
    for (const [row, x] of [-map.halfX * 0.62, -map.halfX * 0.22, map.halfX * 0.22, map.halfX * 0.62].entries()) {
      const count = Math.floor((map.halfZ * 2) / (size + 0.12)); const at = (k: number) => { const u = k / count; return { y: 4.95 - Math.sin(u * Math.PI) * 0.75, z: -map.halfZ + u * map.halfZ * 2 }; };
      for (let k = 0; k < count; k++) {
        const g = new PlaneGeometry(size, size); const i = (k * 5 + row) % n; const uv = g.getAttribute('uv'); for (let v = 0; v < uv.count; v++) uv.setX(v, (i + uv.getX(v)) / n);
        const { y, z } = at(k + 0.5); g.translate(0, -size / 2, 0); g.rotateY(Math.PI / 2); g.translate(x, y, z); list.push(g);
        const a = at(k); const b = at(k + 1); const r = new CylinderGeometry(0.012, 0.012, Math.hypot(b.y - a.y, b.z - a.z), 3); r.rotateX(Math.atan2(b.z - a.z, b.y - a.y)); r.translate(x, (a.y + b.y) / 2, (a.z + b.z) / 2); ropes.push(r);
      }
    }
    this.scene.add(new Mesh(mergeGeometries(ropes), new MeshBasicMaterial({ color: 0x3a332c })));
    const material = new MeshStandardMaterial({ map: papelPicado(), alphaTest: 0.5, side: DoubleSide, roughness: 0.9, emissive: 0xffffff, emissiveIntensity: 0.16 }); material.emissiveMap = material.map;
    material.onBeforeCompile = (s) => { s.uniforms.uTime = this.time; s.vertexShader = `uniform float uTime;\n${s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat hang = 1.0 - uv.y; transformed.x += (sin(uTime * 2.1 + position.z * 1.3) * 0.16 + sin(uTime * 3.7 + position.z * 2.9) * 0.06) * hang;')}`; };
    const mesh = new Mesh(mergeGeometries(list), material); mesh.castShadow = false; mesh.frustumCulled = false; this.scene.add(mesh); return mesh;
  }
  private readonly time = { value: 0 };
  update(t: number, at: Vector3): void { this.time.value = t; this.sky.update(t); this.sky.mesh.position.copy(at); }
  dispose(): void {
    this.sky.dispose(); this.environment.dispose(); this.materials.dispose(); this.sun.dispose(); (this.flags?.material as MeshStandardMaterial | undefined)?.map?.dispose();
    this.scene.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshStandardMaterial).dispose(); } });
  }
}
