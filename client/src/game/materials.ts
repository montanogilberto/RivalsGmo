import { DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, RGBAFormat, type Texture, type Vector3, type WebGLProgramParametersWithUniforms } from 'three';
import type { Finish } from '@asalto/shared';
import { CAUSTIC_MEAN, causticTexture } from './caustics';
import { paintPixels, type Painted, type SurfaceKind } from './textures';

const KIND: Record<Finish, { kind: SurfaceKind; relief: number; metal: number }> = {
  concrete: { kind: 'concrete', relief: 0.8, metal: 0 }, metal: { kind: 'metal', relief: 0.7, metal: 0.55 }, wood: { kind: 'wood', relief: 0.9, metal: 0 }, stone: { kind: 'stone', relief: 0.9, metal: 0 },
  sand: { kind: 'sand', relief: 0.5, metal: 0 }, plaster: { kind: 'dirt', relief: 0.25, metal: 0 }, dirt: { kind: 'dirt', relief: 0.8, metal: 0 }, grass: { kind: 'grass', relief: 0.8, metal: 0 }, bark: { kind: 'bark', relief: 1, metal: 0 }, snow: { kind: 'snow', relief: 0.6, metal: 0 },
  ice: { kind: 'ice', relief: 0.8, metal: 0 }, asphalt: { kind: 'asphalt', relief: 0.7, metal: 0 }, coral: { kind: 'coral', relief: 1, metal: 0 }, flesh: { kind: 'flesh', relief: 1, metal: 0 }, lava: { kind: 'lava', relief: 0.9, metal: 0 }, glow: { kind: 'ice', relief: 0.6, metal: 0 },
};
const painted = new Map<string, Painted>();
/** Average of the brightness map; the colours of the materials make up for it. */
const MEAN = 0.62;

/** Paints in the background, so the loading screen keeps moving. */
export async function loadSurfaces(size: number, finishes: readonly Finish[], extra: readonly SurfaceKind[] = []): Promise<void> {
  await Promise.all([...new Set([...finishes.map((f) => KIND[f].kind), ...extra])].filter((k) => !painted.has(k + size)).map((kind) => new Promise<void>((resolve) => {
    const worker = new Worker(new URL('./textures.worker.ts', import.meta.url), { type: 'module' });
    const done = () => { worker.terminate(); resolve(); };
    worker.onmessage = (e: MessageEvent<Painted>) => { painted.set(kind + size, e.data); done(); };
    worker.onerror = done; // `surface` then paints it itself, at the cost of a pause
    worker.postMessage({ kind, size, more: true });
  })));
}

/** What a surface is made of. `orm`: how open (red), rough (green) and metallic (blue), as three.js reads them. The alpha of `normal` is the height. */
export interface Surface { map: Texture; normal: Texture; orm: Texture; glow?: Texture }
/** Light gathered by the water above. `sun`: towards it. `level`: only below this height. */
export interface Water { sun: Vector3; level: number; strength: number }

const PLACE = 'vec4 place4 = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nplace4 = instanceMatrix * place4;\n#endif\nvPlace = (modelMatrix * place4).xyz;';

export class Materials {
  private readonly surfaces = new Map<SurfaceKind, Surface>();
  private readonly made = new Map<string, MeshStandardMaterial>();
  private readonly size: number; private readonly anisotropy: number; private readonly water: Water | null; private readonly caustics: Texture | null;
  private readonly time = { value: 0 };
  constructor(size: number, anisotropy: number, water: Water | null = null) { this.size = size; this.anisotropy = anisotropy; this.water = water; this.caustics = water ? causticTexture(anisotropy) : null; }

  surface(kind: SurfaceKind): Surface {
    let t = this.surfaces.get(kind); if (t) return t;
    const n = this.size; const { main: src, more } = painted.get(kind + n) ?? paintPixels(kind, n, true); const extra = more!;
    const [map, normal, orm] = [new Uint8Array(n * n * 4), new Uint8Array(n * n * 4), new Uint8Array(n * n * 4)];
    for (let i = 0; i < n * n * 4; i += 4) {
      const v = Math.min(255, Math.max(0, (MEAN + (src[i + 3]! / 255 - 0.5) * 0.85) * 255));
      map[i] = map[i + 1] = map[i + 2] = v; map[i + 3] = 255;
      const x = src[i]! / 127.5 - 1; const y = src[i + 1]! / 127.5 - 1;
      normal[i] = src[i]!; normal[i + 1] = src[i + 1]!; normal[i + 2] = (Math.sqrt(Math.max(0, 1 - x * x - y * y)) * 0.5 + 0.5) * 255; normal[i + 3] = extra[i]!;
      orm[i] = extra[i + 1]!; orm[i + 1] = src[i + 2]!; orm[i + 2] = extra[i + 2]!; orm[i + 3] = 255;
    }
    const make = (data: Uint8Array<ArrayBuffer>) => { const x = new DataTexture(data, n, n, RGBAFormat); x.wrapS = x.wrapT = RepeatWrapping; x.magFilter = LinearFilter; x.minFilter = LinearMipmapLinearFilter; x.generateMipmaps = true; x.anisotropy = this.anisotropy; x.needsUpdate = true; return x; };
    t = { map: make(map), normal: make(normal), orm: make(orm) };
    // What is still molten shines through the cracks.
    if (kind === 'lava') { const hot = new Uint8Array(n * n * 4); for (let i = 0; i < n * n * 4; i += 4) { hot[i] = hot[i + 1] = hot[i + 2] = extra[i + 3]!; hot[i + 3] = 255; } t.glow = make(hot); }
    this.surfaces.set(kind, t); return t;
  }
  get(finish: Finish, color: number): MeshStandardMaterial {
    const key = finish + color; let m = this.made.get(key); if (m) return m;
    const k = KIND[finish]; const t = this.surface(k.kind);
    m = new MeshStandardMaterial({ color, map: t.map, normalMap: t.normal, roughnessMap: t.orm, aoMap: t.orm, aoMapIntensity: 0.55, metalness: k.metal, metalnessMap: k.metal ? t.orm : null, vertexColors: true });
    m.color.multiplyScalar(1 / MEAN);
    if (t.glow) { m.emissive.set(0xff5a12); m.emissiveMap = t.glow; m.emissiveIntensity = 2.2; } else if (finish === 'glow') { m.emissive.set(color); m.emissiveIntensity = 0.8; m.emissiveMap = t.map; }
    m.normalScale.setScalar(k.relief); this.extend(m, null); this.made.set(key, m); return m;
  }
  /** For shapes without texture coordinates: the surface is laid on them from the three sides, by where they stand in the world. */
  wrap(m: MeshStandardMaterial, kind: SurfaceKind, metres: number, relief = 0.8): MeshStandardMaterial { this.extend(m, { surface: this.surface(kind), metres, relief }); return m; }

  private extend(m: MeshStandardMaterial, wrap: { surface: Surface; metres: number; relief: number } | null): void {
    const { water, caustics } = this;
    m.customProgramCacheKey = () => `place${wrap ? 'W' : m.metalnessMap ? 'M' : ''}${water ? 'C' : ''}`;
    m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlace;').replace('#include <project_vertex>', `#include <project_vertex>\n${PLACE}`);
      let head = 'varying vec3 vPlace;\n'; let f = s.fragmentShader;
      // Openness, roughness and metal are in one texture: read once, not three times.
      if (!wrap) f = f.replace('#include <metalnessmap_fragment>', `float metalnessFactor = metalness${m.metalnessMap ? ' * texelRoughness.b' : ''};`).replace('#include <aomap_fragment>', m.aoMap ? 'float open1 = (texelRoughness.r - 1.0) * aoMapIntensity + 1.0; reflectedLight.indirectDiffuse *= open1; reflectedLight.indirectSpecular *= open1;' : '');
      if (wrap) {
        Object.assign(s.uniforms, { tWrap: { value: wrap.surface.map }, tWrapNormal: { value: wrap.surface.normal }, tWrapOrm: { value: wrap.surface.orm }, uWrap: { value: [1 / wrap.metres, wrap.relief] } });
        head += 'uniform sampler2D tWrap, tWrapNormal, tWrapOrm; uniform vec2 uWrap; float wrapOpen = 1.0;\n';
        f = f.replace('#include <normal_fragment_maps>', /* glsl */`
          vec3 wn = inverseTransformDirection(normal, viewMatrix); vec3 ww = wn * wn; ww *= ww; ww /= ww.x + ww.y + ww.z; vec3 wp = vPlace * uWrap.x;
          vec3 wtone = vec3(texture2D(tWrap, wp.zy).r, texture2D(tWrap, wp.xz).r, texture2D(tWrap, wp.xy).r); diffuseColor.rgb *= dot(wtone, ww) * ${(1 / MEAN).toFixed(4)};
          vec3 worm = texture2D(tWrapOrm, wp.zy).rgb * ww.x + texture2D(tWrapOrm, wp.xz).rgb * ww.y + texture2D(tWrapOrm, wp.xy).rgb * ww.z; wrapOpen = mix(1.0, worm.r, 0.65); roughnessFactor *= mix(1.0, worm.g, 0.8);
          vec2 wx = texture2D(tWrapNormal, wp.zy).xy * 2.0 - 1.0, wy = texture2D(tWrapNormal, wp.xz).xy * 2.0 - 1.0, wz = texture2D(tWrapNormal, wp.xy).xy * 2.0 - 1.0;
          wn = normalize(wn + (vec3(0.0, wx.y, wx.x) * ww.x + vec3(wy.x, 0.0, wy.y) * ww.y + vec3(wz.xy, 0.0) * ww.z) * uWrap.y); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);`)
          .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= wrapOpen; reflectedLight.indirectSpecular *= wrapOpen;');
      }
      if (water) {
        Object.assign(s.uniforms, { tCaustics: { value: caustics }, uWaterTime: this.time, uWaterSun: { value: water.sun }, uWater: { value: [water.level, water.strength] } });
        head += 'uniform sampler2D tCaustics; uniform float uWaterTime; uniform vec3 uWaterSun; uniform vec2 uWater;\n';
        // Only on light that comes straight from the sun: in the shade there is none. Two nets slide across each other, and only where both are bright is it bright.
        f = f.replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
          vec2 cp = (vPlace.xz - uWaterSun.xz / max(uWaterSun.y, 0.2) * vPlace.y) * 0.16;
          float net = min(texture2D(tCaustics, cp + uWaterTime * vec2(0.013, 0.009)).r, texture2D(tCaustics, cp * 0.83 + vec2(0.37, 0.61) - uWaterTime * vec2(0.010, 0.014)).r) * ${(1 / CAUSTIC_MEAN).toFixed(2)};
          float under = smoothstep(uWater.x, uWater.x - 0.35, vPlace.y) * uWater.y; reflectedLight.directDiffuse *= 1.0 + (min(net * net * 1.5, 5.0) - 0.7) * under;`);
      }
      s.fragmentShader = f.replace('#include <common>', `#include <common>\n${head}`);
    };
  }
  update(t: number): void { this.time.value = t; }
  dispose(): void { for (const m of this.made.values()) m.dispose(); for (const t of this.surfaces.values()) { t.map.dispose(); t.normal.dispose(); t.orm.dispose(); t.glow?.dispose(); } this.caustics?.dispose(); }
}
