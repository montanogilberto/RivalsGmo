import { AdditiveBlending, BackSide, Color, IcosahedronGeometry, MathUtils, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import type { SkyConfig } from './config';
import { SkyModel } from './scattering';

const NOISE = /* glsl */`
  float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f *= f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + 1.0), f.x), f.y), f.z); }`;

/** The dome behind everything. One shader for all the worlds: air, clouds, stars, northern lights... each switched by its own data. */
export class Sky {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
  readonly model: SkyModel | null;
  private readonly horizon: number;

  /** `forReflections`: without what is too small, or too bright, to be reflected; the sun is a light of its own. `fine`: more detail in the clouds. */
  constructor(o: SkyConfig, sun: Vector3, light: Color, fine: boolean, forReflections = false) {
    this.model = o.air ? new SkyModel(o.air, sun, light, o.brightness ?? 0.4) : null;
    this.horizon = o.horizon?.strength ?? 0;
    const g = o.gradient ?? { top: 0, middle: 0, bottom: 0 };
    const material = new ShaderMaterial({
      side: BackSide, depthWrite: false, fog: false, defines: { AIR: o.air ? 1 : 0, CLOUDS: o.clouds ? (fine ? 5 : 3) : 0, AURORA: o.aurora && !forReflections ? 1 : 0 },
      uniforms: {
        uLevel: { value: 1 }, uTime: { value: 0 }, uSun: { value: sun.clone().normalize() }, uLight: { value: light.clone().multiplyScalar(this.model?.exposure ?? 0) }, uForward: { value: this.model?.forward ?? 0 },
        tRayleigh: { value: this.model?.rayleigh ?? null }, tMie: { value: this.model?.mie ?? null },
        uTop: { value: new Color(g.top) }, uMiddle: { value: new Color(g.middle) }, uBottom: { value: new Color(g.bottom) },
        uCover: { value: o.clouds?.cover ?? 0 }, uCloud: { value: new Color(o.clouds?.color ?? 0xffffff) }, uDrift: { value: o.clouds?.speed ?? 1 },
        uDisc: { value: new Color(o.disc?.color ?? 0) }, uSize: { value: forReflections || !o.disc ? 2 : Math.cos(MathUtils.degToRad(o.disc.size)) },
        uStars: { value: forReflections ? 0 : o.stars ?? 0 }, uNebula: { value: new Color(o.nebula ?? 0) },
        uAuroraLow: { value: new Color(o.aurora?.low ?? 0).multiplyScalar(o.aurora?.strength ?? 0) }, uAuroraHigh: { value: new Color(o.aurora?.high ?? 0).multiplyScalar(o.aurora?.strength ?? 0) },
        uHorizon: { value: new Color(o.horizon?.color ?? 0) }, uHorizonLevel: { value: this.horizon },
      },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: /* glsl */`
        uniform sampler2D tRayleigh, tMie;
        uniform float uLevel, uTime, uForward, uCover, uDrift, uSize, uStars, uHorizonLevel;
        uniform vec3 uSun, uLight, uTop, uMiddle, uBottom, uCloud, uDisc, uNebula, uAuroraLow, uAuroraHigh, uHorizon;
        varying vec3 vDir;
        ${NOISE}
        vec2 place(vec3 d) { // where the table keeps this direction
          float around = acos(clamp(dot(normalize(d.xz + 1e-6), normalize(uSun.xz + 1e-6)), -1.0, 1.0)) / 3.14159265;
          return vec2(around, sqrt(max(0.0, d.y))) * ${(31 / 32).toFixed(5)} + ${(0.5 / 32).toFixed(5)};
        }
        void main() {
          vec3 d = normalize(vDir);
          float mu = dot(d, uSun);
          vec3 c = d.y > 0.0 ? mix(uMiddle, uTop, pow(d.y, 0.6)) : mix(uMiddle, uBottom, pow(-d.y, 0.5));
          #if AIR
            vec2 at = place(d);
            float g = uForward;
            float mie = 0.1193662 * (1.0 - g * g) * (1.0 + mu * mu) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
            vec3 air = (texture2D(tRayleigh, at).rgb * 0.0596831 * (1.0 + mu * mu) + texture2D(tMie, at).rgb * min(mie, 1.6)) * uLight;
            c += air * mix(1.0, 0.55, smoothstep(0.0, -0.35, d.y));
          #endif
          vec3 stars = vec3(0.0);
          if (uStars > 0.0) {
            vec3 cell = floor(d * 160.0); float s = hash(cell); vec3 q = fract(d * 160.0) - 0.5;
            float twinkle = 0.75 + 0.25 * sin(uTime * (1.0 + s * 3.0) + s * 900.0);
            stars = uStars * step(0.988, s) * smoothstep(0.45, 0.0, length(q)) * (0.4 + 1.6 * fract(s * 517.0)) * twinkle * mix(vec3(1.0, 0.8, 0.62), vec3(0.7, 0.82, 1.0), fract(s * 91.0));
          }
          if (uNebula.r + uNebula.g + uNebula.b > 0.0) {
            float n = noise(d * 3.0) * 0.55 + noise(d * 7.0) * 0.3 + noise(d * 17.0) * 0.15;
            c += uNebula * smoothstep(0.42, 0.85, n) + uNebula.brg * smoothstep(0.55, 0.9, noise(d * 4.0 + 9.0)) * 0.6;
          }
          #if AURORA
            if (d.y > 0.02) {
              vec2 p = d.xz / (d.y + 0.25) * 1.4; float t = uTime * 0.05; float fold = 0.0;
              for (int i = 0; i < 3; i++) { float f = float(i); float line = p.y + sin(p.x * (1.1 + f * 0.6) + t * (3.0 + f) + f * 2.0) * 0.45 + noise(vec3(p * 1.5, t * 4.0 + f * 7.0)) * 0.8 + f * 0.9 - 0.4; fold += exp(-line * line * 9.0) * (0.55 + 0.45 * noise(vec3(p.x * 9.0, t * 12.0, f))); }
              c += mix(uAuroraLow, uAuroraHigh, smoothstep(0.1, 0.65, d.y)) * fold * smoothstep(0.02, 0.2, d.y);
            }
          #endif
          if (uSize < 1.0) {
            float edge = max(2e-5, fwidth(mu)); // as sharp as the screen allows, however small
            c += stars * (1.0 - smoothstep(uSize - 0.01, uSize, mu));
            c = mix(c + uDisc * 0.3 * pow(max(0.0, mu), 48.0), uDisc * 2.2 * (0.85 + 0.2 * noise(d * 20.0)), smoothstep(uSize - edge, uSize + edge, mu));
          } else c += stars;
          #if CLOUDS
            if (d.y > 0.0) {
              vec2 p = d.xz / (d.y + 0.14) * 1.15 + uTime * 0.006 * uDrift; float n = 0.0, m = 0.0, a = 0.5;
              vec2 q = p, ql = p + uSun.xz * 0.16;
              for (int i = 0; i < CLOUDS; i++) { n += noise(vec3(q, uTime * 0.01 * uDrift + float(i) * 5.0)) * a; if (i < 3) m += noise(vec3(ql, uTime * 0.01 * uDrift + float(i) * 5.0)) * a; q = q * 2.07 + 3.1; ql = ql * 2.07 + 3.1; a *= 0.5; }
              float thick = smoothstep(1.0 - uCover, 1.32 - uCover, n + 0.12);
              // Darker where there is more cloud on the way to the sun; bright rims in front of it.
              float lit = clamp(0.95 - (m - 0.38) * 1.5, 0.3, 1.2) + pow(max(0.0, mu), 8.0) * (1.0 - thick) * 1.2;
              float level = max(dot(c, vec3(0.33)), 0.05);
              c = mix(c, uCloud * lit * (level * 1.1 + 0.32 * min(1.0, level * 3.0)), thick * smoothstep(0.0, 0.16, d.y) * 0.9);
            }
          #endif
          c += uHorizon * uHorizonLevel * exp(-abs(d.y + 0.02) * 9.0) * (0.6 + 0.6 * noise(vec3(d.xz * 4.0, uTime * 0.12)));
          gl_FragColor = vec4(c * uLevel, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new Mesh(new SphereGeometry(0.5, 32, 20), material);
    this.mesh.frustumCulled = false;
  }
  set level(v: number) { this.mesh.material.uniforms['uLevel']!.value = v; }
  update(time: number): void {
    const u = this.mesh.material.uniforms;
    u['uTime']!.value = time;
    u['uHorizonLevel']!.value = this.horizon * (1 + Math.sin(time * 0.6) * 0.12 + Math.sin(time * 1.7) * 0.06);
  }
  dispose(): void { this.model?.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** A planet or moon far away: bands or continents, a night side, and air that glows along its edge. */
export function planet(o: { r: number; colors: readonly [number, number, number]; air?: number; bands?: number; sun: Vector3; detail?: number }): Mesh {
  const uniforms = { uA: { value: new Color(o.colors[0]) }, uB: { value: new Color(o.colors[1]) }, uC: { value: new Color(o.colors[2]) }, uAir: { value: new Color(o.air ?? 0) }, uBands: { value: o.bands ?? 0 }, uSun: { value: o.sun.clone().normalize() }, uTime: { value: 0 } };
  const vertexShader = 'varying vec3 vN, vP, vView; void main() { vN = normalize(mat3(modelMatrix) * normal); vP = normalize(position); vec4 w = modelMatrix * vec4(position, 1.0); vView = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }';
  const body = new Mesh(new IcosahedronGeometry(o.r, o.detail ?? 12), new ShaderMaterial({
    uniforms, vertexShader, fog: false,
    fragmentShader: /* glsl */`uniform vec3 uA, uB, uC, uAir, uSun; uniform float uBands; varying vec3 vN, vP, vView; ${NOISE}
      void main() {
        vec3 q = vP * 2.6; float n = noise(q + noise(q * 2.3) * 1.3) * 0.6 + noise(q * 4.7) * 0.27 + noise(q * 11.0) * 0.13;
        float stripe = 0.5 + 0.5 * sin((vP.y + (n - 0.5) * 0.12) * uBands);
        vec3 c = uBands > 0.0 ? mix(uA, uB, stripe) + (uC - uA) * smoothstep(0.55, 0.75, n) * 0.5 : mix(uA, uB, smoothstep(0.5, 0.56, n));
        if (uBands == 0.0) c = mix(c, uC, smoothstep(0.52, 0.72, noise(q * 1.7 + 20.0) * 0.6 + noise(q * 6.0 + 7.0) * 0.4));
        float day = smoothstep(-0.3, 0.55, dot(vN, uSun)); float rim = pow(1.0 - max(0.0, dot(vN, vView)), 3.0);
        gl_FragColor = vec4(c * (0.02 + day * 1.1) + c * uAir * 0.12 + uAir * rim * (0.18 + day * 1.4), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  if (o.air !== undefined) body.add(new Mesh(new IcosahedronGeometry(o.r * 1.06, o.detail ?? 12), new ShaderMaterial({
    uniforms, vertexShader, fog: false, transparent: true, depthWrite: false, side: BackSide, blending: AdditiveBlending,
    fragmentShader: `uniform vec3 uAir, uSun; varying vec3 vN, vView; void main() { float edge = max(0.0, -dot(vN, vView)); gl_FragColor = vec4(uAir * pow(edge * 2.9, 2.0) * smoothstep(-0.2, 0.5, dot(vN, uSun)) * 0.8, 0.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })));
  return body;
}
