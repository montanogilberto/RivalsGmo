import { AdditiveBlending, BackSide, Color, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, type BufferGeometry, type Vector3 } from 'three';
import type { ArenaMap } from '@asalto/shared';
import type { Surface } from '../materials';
import { SEA_LEVEL } from './terrain';

/**
 * Gerstner waves: every drop goes around a circle instead of up and down, so crests are narrow and troughs wide, as in the sea.
 * Direction, length in metres, height, and how pointed. The speed is not chosen: long waves are faster, by the law of deep water.
 */
const WAVES: readonly (readonly [x: number, z: number, length: number, height: number, sharp: number])[] = [[0.25, 0.97, 21, 0.26, 0.75], [-0.35, 0.94, 13, 0.15, 0.8], [0.62, 0.78, 8.3, 0.085, 0.85], [-0.75, 0.66, 5.1, 0.05, 0.8], [0.1, 0.99, 3.3, 0.03, 0.7]];
const f = (v: number) => v.toFixed(5);
/** `size`: 0..1, how much of the wave is left; it dies near the beach. */
const GERSTNER = /* glsl */`
  void gerstner(vec2 at, float t, float size, out vec3 move, out vec3 up) {
    move = vec3(0.0); up = vec3(0.0, 1.0, 0.0); float a, c, s;
    ${WAVES.map(([x, z, length, height, sharp]) => { const n = Math.hypot(x, z); const [dx, dz] = [x / n, z / n]; const k = (Math.PI * 2) / length; const steep = sharp / (k * height * WAVES.length); return `
    a = ${f(k)} * dot(vec2(${f(dx)}, ${f(dz)}), at) - ${f(Math.sqrt(9.81 * k))} * t; c = cos(a) * size; s = sin(a) * size;
    move += vec3(${f(steep * height * dx)} * c, ${f(height)} * s, ${f(steep * height * dz)} * c); up -= vec3(${f(dx * k * height)} * c, ${f((sharp / WAVES.length) * 1)} * s, ${f(dz * k * height)} * c);`; }).join('')}
    up = normalize(up);
  }`;

export interface WaterSheet { mesh: Mesh<BufferGeometry>; update(t: number): void }

/** The sea in front of a beach, on the side of -Z. */
export function sea(map: ArenaMap, waves: Surface, fine: boolean): WaterSheet {
  const start = map.halfZ + 3; const cells = fine ? 180 : 80; const g = new PlaneGeometry(1, 1, cells, cells); g.rotateX(-Math.PI / 2); const p = g.getAttribute('position');
  // Finer near the beach and in the middle, where people look.
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2; const v = 0.5 - p.getZ(i); p.setXYZ(i, Math.sign(u) * (Math.abs(u) * 70 + Math.abs(u) ** 3 * 180), SEA_LEVEL, -start - v * 40 - v ** 3 * 190); }
  const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.09, metalness: 0, transparent: true }); const time = { value: 0 };
  m.customProgramCacheKey = () => 'sea';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: time, tWaves: { value: waves.normal }, uShallow: { value: new Color(0x4fd6c4) }, uDeep: { value: new Color(0x07506e) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime; varying vec3 vSea; varying vec3 vUp; varying float vCrest;\n${GERSTNER}`)
      .replace('#include <beginnormal_vertex>', `float deep = (-position.z - ${f(start - 0.5)}) * 0.13; vec3 move, up; gerstner(position.xz, uTime, 0.12 + 0.88 * smoothstep(0.2, 3.5, deep), move, up); vec3 objectNormal = up; vUp = up;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = position + move; vSea = vec3(position.xz, deep + move.y); vCrest = move.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform sampler2D tWaves; uniform vec3 uShallow, uDeep; varying vec3 vSea; varying vec3 vUp; varying float vCrest;')
      .replace('#include <color_fragment>', /* glsl */`
        vec4 r1 = texture2D(tWaves, vSea.xy * 0.11 + uTime * vec2(0.012, 0.03)), r2 = texture2D(tWaves, vSea.xy * 0.047 - uTime * vec2(0.014, -0.012));
        float deep = max(0.0, vSea.z); float sheet = (r1.a + r2.a) * 0.5;
        // On the crests, and along the line where the water meets the sand, which comes and goes.
        float foam = smoothstep(0.24, 0.5, vCrest + (sheet - 0.5) * 0.35) * 0.55 + smoothstep(0.42, 0.0, deep + (sheet - 0.5) * 0.5 + sin(uTime * 0.7 + vSea.x * 0.09) * 0.07) * 0.9;
        foam = clamp(foam, 0.0, 1.0) * smoothstep(0.3, 0.6, sheet + foam * 0.25);
        diffuseColor.rgb = mix(mix(uShallow, uDeep, 1.0 - exp(-deep * 0.75)) * 0.55, vec3(0.92), foam); diffuseColor.a = clamp(smoothstep(-0.02, 1.5, deep) * 0.9 + 0.08 + foam, 0.0, 1.0) * smoothstep(-0.12, 0.02, deep);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.85, foam);')
      .replace('#include <normal_fragment_maps>', 'vec2 rip = (r1.xy + r2.xy - 1.0) * 0.55 / (1.0 + length(vViewPosition) * 0.03); normal = normalize((viewMatrix * vec4(normalize(vUp + vec3(rip.x, 0.0, rip.y)), 0.0)).xyz);');
  };
  const mesh = new Mesh<BufferGeometry>(g, m); mesh.frustumCulled = false; mesh.receiveShadow = false; mesh.renderOrder = 1; return { mesh, update: (t) => { time.value = t; } };
}

/** The surface seen from the bottom: a bright window overhead, and past its edge, where light can no longer get out, only a mirror of the deep. */
export function ceiling(height: number, sun: Vector3, bright: number, deep: number, fine: boolean): WaterSheet {
  const cells = fine ? 110 : 60; const g = new PlaneGeometry(1, 1, cells, cells); g.rotateX(-Math.PI / 2); const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const [x, z] = [p.getX(i) * 2, p.getZ(i) * 2]; p.setXYZ(i, Math.sign(x) * (Math.abs(x) * 35 + x * x * 45), 0, Math.sign(z) * (Math.abs(z) * 35 + z * z * 45)); }
  const uniforms = { uTime: { value: 0 }, uSun: { value: sun.clone().normalize() }, uBright: { value: new Color(bright) }, uDeep: { value: new Color(deep) } };
  const mesh = new Mesh<BufferGeometry>(g, new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: BackSide, blending: AdditiveBlending,
    vertexShader: `uniform float uTime; varying vec3 vUp, vAt; ${GERSTNER} void main() { vec3 move, up; gerstner(position.xz * 1.6, uTime, 1.0, move, up); vUp = up; vec4 w = modelMatrix * vec4(position + move * 1.4, 1.0); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`uniform vec3 uSun, uBright, uDeep; uniform float uTime; varying vec3 vUp, vAt;
      void main() {
        vec3 d = normalize(vAt - cameraPosition); vec2 q = vAt.xz;
        vec3 n = normalize(vUp + vec3(sin(q.x * 2.3 + q.y * 1.1 + uTime * 1.9) + sin(q.x * -1.3 + q.y * 3.1 + uTime * 2.3), 0.0, sin(q.y * 2.7 - q.x * 0.9 + uTime * 1.7) + sin(q.y * 1.9 + q.x * 2.9 - uTime * 2.1)) * 0.045);
        vec3 out1 = refract(d, -n, 1.33); float open = smoothstep(0.0, 0.25, length(out1) > 0.0 ? out1.y : 0.0);
        float glint = pow(max(0.0, dot(normalize(out1 + 1e-5), uSun)), 90.0) * 2.2 + pow(max(0.0, dot(normalize(out1 + 1e-5), uSun)), 8.0) * 0.35;
        vec3 c = mix(uDeep * 0.12, uBright * (0.3 + glint), open);
        gl_FragColor = vec4(c, exp(-length(vAt - cameraPosition) * 0.028));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.position.y = height; mesh.frustumCulled = false; mesh.renderOrder = 11; return { mesh, update: (t) => { uniforms.uTime.value = t; } };
}
