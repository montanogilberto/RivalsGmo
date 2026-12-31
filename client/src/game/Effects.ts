import { AdditiveBlending, BoxGeometry, CircleGeometry, Color, DynamicDrawUsage, InstancedInterleavedBuffer, InstancedMesh, InterleavedBufferAttribute, Matrix4, MeshBasicMaterial, NormalBlending, PlaneGeometry, PointLight, Quaternion, ShaderMaterial, Vector3, type InterleavedBuffer, type Scene } from 'three';
import type { Box } from '@asalto/shared';

/**
 * Many small camera-facing squares in one draw call. The processor only writes how each one starts; the graphics card works out where it is
 * now, from its age: with gravity g and drag d, the speed tends to g/d and the rest of the start fades as exp(-d t). Nothing is uploaded while they fly.
 */
class Cloud {
  readonly mesh: InstancedMesh<PlaneGeometry, ShaderMaterial>; private readonly n: number; private next = 0; private from = 0; private fresh = 0; private readonly data: InterleavedBuffer; private readonly now = { value: 0 };
  constructor(scene: Scene, n: number, kind: 'glow' | 'smoke' | 'paper') {
    this.n = n; const g = new PlaneGeometry(1, 1); const data = this.data = new InstancedInterleavedBuffer(new Float32Array(n * 16), 16).setUsage(DynamicDrawUsage);
    // Place and moment it starts; speed and life; size, growth, gravity, drag; colour and spin.
    ['aFrom', 'aSpeed', 'aShape', 'aTint'].forEach((name, i) => g.setAttribute(name, new InterleavedBufferAttribute(data, 4, i * 4)));
    const shape = kind === 'paper' ? 'float a = 1.0;' : 'float a = smoothstep(0.5, 0.0, length(vUv - 0.5));';
    this.mesh = new InstancedMesh(g, new ShaderMaterial({ transparent: true, depthWrite: kind === 'paper', blending: kind === 'glow' ? AdditiveBlending : NormalBlending, uniforms: { uNow: this.now },
      vertexShader: /* glsl */`
        attribute vec4 aFrom, aSpeed, aShape, aTint; uniform float uNow; varying vec3 vTint; varying vec2 vUv; varying float vFade;
        void main() {
          float t = uNow - aFrom.w, life = aSpeed.w; if (t < 0.0 || t >= life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float d = max(aShape.w, 0.05); vec3 fall = vec3(0.0, -aShape.z / d, 0.0); float left = exp(-d * t);
          vec3 at = aFrom.xyz + (aSpeed.xyz - fall) * (1.0 - left) / d + fall * t; vec3 speed = (aSpeed.xyz - fall) * left + fall;
          at.y = max(at.y, 0.02); vTint = aTint.rgb; vUv = uv; vFade = min(1.0, (1.0 - t / life) * 1.6); float size = max(0.0, aShape.x + aShape.y * t);
          vec4 p = viewMatrix * vec4(at, 1.0); vec2 q = position.xy * size;
          ${kind === 'glow' ? '// A spark is as long as the way it covers while the eye looks.\n          vec2 way = (viewMatrix * vec4(speed, 0.0)).xy * 0.012; float far = length(way); if (size < 0.2 && far > size) { vec2 along = way / far; q = along * position.y * (size + far) + vec2(-along.y, along.x) * position.x * size; }' : `float spin = aTint.w * t + aFrom.w * 917.0 + float(gl_InstanceID); float c = cos(spin), s = sin(spin); q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);${kind === 'paper' ? ' q.y *= abs(cos(spin * 1.7));' : ''}`}
          p.xy += q; gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `varying vec3 vTint; varying vec2 vUv; varying float vFade; void main() { ${shape} gl_FragColor = vec4(vTint${kind === 'glow' ? ' * 2.0' : ''}, a * vFade${kind === 'smoke' ? ' * 0.45' : ''});\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }), n);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.count = 0; scene.add(this.mesh);
  }
  add(at: Vector3, v: Vector3, color: Color, o: { life: number; size: number; grow?: number; gravity?: number; drag?: number; spin?: number }): void {
    const i = this.next; this.next = (i + 1) % this.n; if (!this.fresh) this.from = i; this.fresh = Math.min(this.n, this.fresh + 1); this.mesh.count = Math.max(this.mesh.count, i + 1);
    (this.data.array as Float32Array).set([at.x, at.y, at.z, this.now.value, v.x, v.y, v.z, o.life, o.size, o.grow ?? 0, o.gravity ?? 0, o.drag ?? 0, color.r, color.g, color.b, o.spin ?? 0], i * 16);
  }
  update(dt: number): void {
    this.now.value += dt; if (!this.fresh) return;
    // Only the new ones travel to the graphics card, in two pieces when they go around the end.
    this.data.clearUpdateRanges(); const end = this.from + this.fresh; this.data.addUpdateRange(this.from * 16, (Math.min(end, this.n) - this.from) * 16); if (end > this.n) this.data.addUpdateRange(0, (end - this.n) * 16); this.data.needsUpdate = true; this.fresh = 0;
  }
}
const FIESTA = [0xe6338b, 0xffb020, 0x1fc8a5, 0x7b4be0, 0xff5a3c, 0x2f8fe8].map((c) => new Color(c));
const HOT = new Color(1, 0.65, 0.25); const DUST = new Color(0.62, 0.58, 0.52); const MINT = new Color(0.24, 1, 0.55); const SMOKE = new Color(0.32, 0.3, 0.32);
const TRACERS = 48; const MARKS = 160;

export class Effects {
  private readonly glow: Cloud; private readonly smoke: Cloud; private readonly paper: Cloud; private readonly tracers: InstancedMesh; private readonly trails: { life: number; from: Vector3; to: Vector3 }[]; private trail = 0;
  private readonly marks: InstancedMesh; private mark = 0; private readonly lamp = new PointLight(0xffb060, 0, 12, 1.8); private readonly boxes: readonly Box[];
  constructor(scene: Scene, boxes: readonly Box[]) {
    this.boxes = boxes; this.glow = new Cloud(scene, 2400, 'glow'); this.smoke = new Cloud(scene, 500, 'smoke'); this.paper = new Cloud(scene, 1400, 'paper');
    this.tracers = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.75, blending: AdditiveBlending, depthWrite: false }), TRACERS); this.tracers.frustumCulled = false; this.trails = Array.from({ length: TRACERS }, () => ({ life: 0, from: new Vector3(), to: new Vector3() }));
    this.marks = new InstancedMesh(new CircleGeometry(0.024, 10), new MeshBasicMaterial({ color: 0x17130f, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), MARKS); this.marks.frustumCulled = false; const none = new Matrix4().makeScale(0, 0, 0); for (let i = 0; i < MARKS; i++) this.marks.setMatrixAt(i, none); scene.add(this.tracers, this.marks, this.lamp);
  }
  private away(k: number): Vector3 { return new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(k); }
  flash(at: Vector3): void { this.lamp.position.copy(at); this.lamp.intensity = 5; this.glow.add(at, new Vector3(), HOT, { life: 0.05, size: 0.42 }); }
  tracer(from: Vector3, to: Vector3): void { const t = this.trails[this.trail]!; this.trail = (this.trail + 1) % TRACERS; t.life = 0.07; t.from.copy(from); t.to.copy(to); }
  /** Which way the surface under a point faces. */
  private normal(p: Vector3): Vector3 {
    if (p.y < 0.03) return new Vector3(0, 1, 0); let best = new Vector3(0, 1, 0); let near = 0.05;
    for (const b of this.boxes) {
      const d = [p.x - b.x, p.y - b.y - b.h / 2, p.z - b.z]; const h = [b.w / 2, b.h / 2, b.d / 2]; if (d.some((v, i) => Math.abs(v) > h[i]! + 0.05)) continue;
      d.forEach((v, i) => { const gap = Math.abs(Math.abs(v) - h[i]!); if (gap < near) { near = gap; best = new Vector3().setComponent(i, Math.sign(v)); } });
    }
    return best;
  }
  impact(at: Vector3): void {
    const n = this.normal(at); const p = at.clone().addScaledVector(n, 0.03); this.marks.setMatrixAt(this.mark, new Matrix4().compose(p.clone().addScaledVector(n, 0.03), new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), n), new Vector3(1, 1, 1))); this.marks.instanceMatrix.needsUpdate = true; this.mark = (this.mark + 1) % MARKS;
    for (let i = 0; i < 14; i++) this.glow.add(p, this.away(2.2).addScaledVector(n, 2.4), HOT, { life: 0.12 + Math.random() * 0.2, size: 0.028, gravity: 12 }); for (let i = 0; i < 2; i++) this.smoke.add(p, this.away(0.4).addScaledVector(n, 0.9), DUST, { life: 0.5, size: 0.12, grow: 0.7, drag: 3 });
  }
  /** Fighters are carved from wood and paper: when hit they lose confetti, not blood. */
  confetti(at: Vector3, count: number, force = 3): void { for (let i = 0; i < count; i++) this.paper.add(at, this.away(force * (0.4 + Math.random())).add(new Vector3(0, force * 0.5, 0)), FIESTA[Math.floor(Math.random() * FIESTA.length)]!, { life: 0.7 + Math.random() * 0.9, size: 0.05 + Math.random() * 0.04, gravity: 6, drag: 2.2, spin: 8 }); }
  /** Sparks that rise from a kit when it is taken. */
  heal(at: Vector3): void { for (let i = 0; i < 60; i++) this.glow.add(at, this.away(1.4).add(new Vector3(0, 1.6, 0)), MINT, { life: 0.5 + Math.random() * 0.4, size: 0.07, drag: 2 }); }
  boom(at: Vector3): void {
    this.lamp.position.copy(at); this.lamp.intensity = 45; for (let i = 0; i < 220; i++) this.glow.add(at, this.away(5 + Math.random() * 9), HOT, { life: 0.25 + Math.random() * 0.35, size: 0.05 + Math.random() * 0.06, gravity: 9, drag: 1.5 }); for (let i = 0; i < 5; i++) this.glow.add(at, this.away(1.5), HOT, { life: 0.18, size: 0.9, grow: 5 });
    for (let i = 0; i < 18; i++) this.smoke.add(at, this.away(3.5), SMOKE, { life: 1.1 + Math.random() * 0.7, size: 0.7, grow: 1.6, drag: 2.6 }); this.confetti(at, 260, 8);
  }
  update(dt: number): void {
    this.glow.update(dt); this.smoke.update(dt); this.paper.update(dt); this.lamp.intensity *= Math.exp(-22 * dt); const m = new Matrix4(); const q = new Quaternion(); const z = new Vector3(0, 0, 1); const mid = new Vector3(); const d = new Vector3();
    this.trails.forEach((t, i) => { if (t.life <= 0) { this.tracers.setMatrixAt(i, m.makeScale(0, 0, 0)); return; } t.life -= dt; d.subVectors(t.to, t.from); const n = d.length() || 0.01; const w = 0.014 * Math.max(0, t.life / 0.07); this.tracers.setMatrixAt(i, m.compose(mid.copy(t.from).addScaledVector(d, 0.5), q.setFromUnitVectors(z, d.normalize()), new Vector3(w, w, n))); }); this.tracers.instanceMatrix.needsUpdate = true;
  }
  clear(): void { const none = new Matrix4().makeScale(0, 0, 0); for (let i = 0; i < MARKS; i++) this.marks.setMatrixAt(i, none); this.marks.instanceMatrix.needsUpdate = true; }
}
