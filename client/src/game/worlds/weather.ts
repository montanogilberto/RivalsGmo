import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, NormalBlending, Points, ShaderMaterial, type Vector3 } from 'three';

/** Particles in the air around the camera: snow, ash, bubbles... Computed on the graphics card. From Super GMO, here all around the player. */
export interface Weather {
  count: number; color: number;
  /** In metres. */
  size: number;
  /** Metres per second. Up is positive. */
  velocity: readonly [number, number, number];
  /** How far each one wanders. */
  sway: number;
  opacity?: number;
  /** Adds light instead of covering. */
  light?: boolean;
}
const AREA = { w: 40, h: 14, d: 40 };

export class Air {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  constructor(w: Weather, sparse: boolean) {
    const n = sparse ? Math.ceil(w.count / 2) : w.count * 2; const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array(n * 3).map(() => Math.random()), 3));
    this.points = new Points(geo, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: w.light ? AdditiveBlending : NormalBlending,
      uniforms: { uTime: { value: 0 }, uAt: { value: [0, 0] }, uColor: { value: new Color(w.color) }, uOpacity: { value: w.opacity ?? 0.8 } },
      vertexShader: /* glsl */`
        uniform float uTime; uniform vec2 uAt; varying float vFade;
        void main() {
          const vec3 area = vec3(${AREA.w.toFixed(1)}, ${AREA.h.toFixed(1)}, ${AREA.d.toFixed(1)});
          vec3 p = position * area + vec3(${w.velocity.map((v) => v.toFixed(3)).join(', ')}) * uTime;
          p += sin(uTime * vec3(0.7, 0.5, 0.9) + position.zxy * 40.0) * ${w.sway.toFixed(3)};
          // Eddies: the turn of a smooth field, so they swirl around each other and never bunch up. Whole waves in the area, or they would jump at its edge.
          vec3 e = p * vec3(${(Math.PI * 2 * 3 / AREA.w).toFixed(5)}, ${(Math.PI * 2 / AREA.h).toFixed(5)}, ${(Math.PI * 2 * 3 / AREA.d).toFixed(5)}) + uTime * 0.23;
          p += vec3(cos(e.y) * sin(e.z * 2.0) - cos(e.z), cos(e.z) * sin(e.x * 2.0) - cos(e.x), cos(e.x) * sin(e.y * 2.0) - cos(e.y)) * ${(w.sway * 0.55).toFixed(3)};
          p.xz = mod(p.xz - uAt, area.xz) - area.xz * 0.5 + uAt; p.y = mod(p.y, area.y);
          vec4 view = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * view;
          // Nothing right in front of the eyes, and no edge where the air ends.
          vFade = smoothstep(0.0, 1.0, p.y) * smoothstep(area.y, area.y - 3.0, p.y) * smoothstep(0.8, 2.5, -view.z) * smoothstep(area.x * 0.5, area.x * 0.38, length(p.xz - uAt));
          gl_PointSize = clamp(${w.size.toFixed(3)} * (0.6 + position.x * 0.8) * projectionMatrix[1][1] * 500.0 / max(0.5, -view.z), 1.5, 24.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor; uniform float uOpacity; varying float vFade;
        void main() {
          gl_FragColor = vec4(uColor, uOpacity * vFade * smoothstep(1.0, 0.3, length(gl_PointCoord - 0.5) * 2.0));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 11;
  }
  update(t: number, at: Vector3): void { const u = this.points.material.uniforms; u.uTime!.value = t; u.uAt!.value = [at.x, at.z]; }
}
