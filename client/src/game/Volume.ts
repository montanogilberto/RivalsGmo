import { Color, CustomBlending, DepthTexture, HalfFloatType, LinearFilter, Matrix4, Mesh, MeshBasicMaterial, NearestFilter, OneFactor, OneMinusSrcColorFactor, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, UnsignedIntType, Vector2, Vector3, WebGLRenderTarget, type DirectionalLight, type PerspectiveCamera, type WebGLRenderer } from 'three';

/** Things on this layer stop the light inside the air. Without sprites, particles, water and far scenery. */
export const SOLID_LAYER = 1;
export const isSolid = (o: { layers: { enable(n: number): void } }): void => o.layers.enable(SOLID_LAYER);
/** Light in the air of a world. */
export interface VolumeLook { /** Of the shafts of sunlight. */ sun: number; /** Banks of mist that drift, 0..1. */ mist?: number; /** Metres in which the air thins to a third. */ height?: number }
export interface Lamp { at: Vector3; color: Color; strength: number }
const LAMPS = 8;

/**
 * Air with a volume. For every pixel of a small picture, walks from the eye to the first solid thing and asks at each step whether the sun
 * reaches that point, using the shadow map that is there anyway: where it does, the air shines. Lamps, crystals and lava have a halo of their own,
 * whose sum along the line is known exactly and needs no steps. The result is laid over the finished picture.
 */
export class Volume {
  private readonly depth: WebGLRenderTarget; private readonly light: WebGLRenderTarget; private readonly eye: PerspectiveCamera; private readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly blank = new MeshBasicMaterial({ colorWrite: false, fog: false }); private readonly march: ShaderMaterial; private readonly lay: ShaderMaterial; private readonly quad: Mesh<PlaneGeometry, ShaderMaterial>; private readonly stage = new Scene(); private readonly size = new Vector2(); private readonly part: number; private readonly sun: DirectionalLight;

  constructor(camera: PerspectiveCamera, look: VolumeLook, sun: DirectionalLight, forward: number, lamps: readonly Lamp[], fine: boolean) {
    this.eye = camera.clone(); this.eye.layers.set(SOLID_LAYER); this.part = fine ? 4 : 5; this.sun = sun;
    this.depth = new WebGLRenderTarget(4, 4, { minFilter: NearestFilter, magFilter: NearestFilter, depthTexture: new DepthTexture(4, 4, UnsignedIntType) });
    this.light = new WebGLRenderTarget(4, 4, { minFilter: LinearFilter, magFilter: LinearFilter, type: HalfFloatType, depthBuffer: false });
    const list = lamps.slice(0, LAMPS); const pad = <T>(make: (l: Lamp | undefined) => T) => Array.from({ length: Math.max(1, list.length) }, (_, i) => make(list[i]));
    const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    this.march = new ShaderMaterial({
      depthTest: false, depthWrite: false, vertexShader, defines: { STEPS: fine ? 14 : 10, LAMPS: list.length },
      uniforms: {
        tDepth: { value: this.depth.depthTexture }, tShadow: { value: null }, uShadow: { value: new Matrix4() }, uBack: { value: new Matrix4() }, uEye: { value: new Vector3() }, uToSun: { value: sun.position.clone().normalize() }, uSunColor: { value: sun.color.clone().multiplyScalar(sun.intensity * look.sun) },
        uAir: { value: new Vector3(forward, look.mist ?? 0, look.height ?? 9) }, uTime: { value: 0 }, uLampAt: { value: pad((l) => l?.at ?? new Vector3()) }, uLampColor: { value: pad((l) => l ? l.color.clone().multiplyScalar(l.strength) : new Color(0)) },
      },
      fragmentShader: /* glsl */`
        precision highp sampler2DShadow;
        uniform sampler2D tDepth; uniform sampler2DShadow tShadow; uniform mat4 uShadow, uBack; uniform vec3 uEye, uToSun, uSunColor, uAir; uniform float uTime; uniform vec3 uLampAt[${Math.max(1, list.length)}], uLampColor[${Math.max(1, list.length)}]; varying vec2 vUv;
        float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f *= f * (3.0 - 2.0 * f);
          return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + 1.0), f.x), f.y), f.z); }
        void main() {
          vec4 q = uBack * vec4(vec3(vUv, texture2D(tDepth, vUv).r) * 2.0 - 1.0, 1.0); vec3 way = q.xyz / q.w - uEye; float far = length(way); vec3 d = way / far; far = min(far, 48.0);
          // Every pixel of a square of four by four starts at another depth; laying the picture down averages them again.
          vec2 px = mod(gl_FragCoord.xy, 4.0); float start = fract((px.x * 4.0 + px.y) * 0.4375 + px.y * 0.21) ;
          float g = uAir.x, mu = dot(d, uToSun); float phase = 0.075 + min(1.4, 0.1193662 * (1.0 - g * g) * (1.0 + mu * mu) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5)));
          float sum = 0.0, bank = 1.0; float ds = far / float(STEPS);
          for (int i = 0; i < STEPS; i++) {
            vec3 p = uEye + d * ds * (float(i) + start); vec3 s = (uShadow * vec4(p, 1.0)).xyz; bool known = all(greaterThan(s, vec3(0.0))) && all(lessThan(s, vec3(1.0)));
            float lit = known ? texture(tShadow, vec3(s.xy, s.z - 0.002)) : 1.0; float thick = exp(-max(p.y, 0.0) / uAir.z);
            // The mist is smooth: every other step is enough.
            if (uAir.y > 0.0 && (i & 1) == 0) bank = mix(1.0, smoothstep(0.25, 0.8, noise(p * vec3(0.22, 0.4, 0.22) + vec3(uTime * 0.12, -uTime * 0.03, uTime * 0.07))) * 2.0, uAir.y);
            sum += lit * thick * bank;
          }
          vec3 c = uSunColor * phase * sum * ds * 0.01;
          #if LAMPS > 0
            for (int i = 0; i < LAMPS; i++) { vec3 o = uEye - uLampAt[i]; float b = dot(o, d); float h = sqrt(max(0.06, dot(o, o) - b * b)); c += uLampColor[i] * (atan((far + b) / h) - atan(b / h)) / h * exp(-h * 0.4) * 0.11; }
          #endif
          gl_FragColor = vec4(1.0 - exp(-c), 1.0);
        }`,
    });
    this.lay = new ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcColorFactor, vertexShader, uniforms: { tLight: { value: this.light.texture }, uTexel: { value: new Vector2() } },
      fragmentShader: 'uniform sampler2D tLight; uniform vec2 uTexel; varying vec2 vUv; void main() { vec3 c = (texture2D(tLight, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tLight, vUv + uTexel * vec2(1.0, -1.0)).rgb + texture2D(tLight, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tLight, vUv + uTexel).rgb) * 0.25; gl_FragColor = vec4(c, 1.0); }',
    });
    this.quad = new Mesh(new PlaneGeometry(2, 2), this.march); this.quad.frustumCulled = false; this.stage.add(this.quad);
  }

  /**
   * Works out the light, before the picture is begun: stopping half way through it to draw somewhere else is slow on many graphics cards.
   * The shadows are those of the frame before; on the first frame there are none yet, and no light either.
   */
  prepare(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, time: number): void {
    const shadow = this.sun.shadow; const map = shadow.map?.depthTexture; this.ready = !!map; if (!map) return;
    renderer.getDrawingBufferSize(this.size); const w = Math.max(1, Math.ceil(this.size.x / this.part)); const h = Math.max(1, Math.ceil(this.size.y / this.part));
    if (this.depth.width !== w || this.depth.height !== h) { this.depth.setSize(w, h); this.light.setSize(w, h); this.lay.uniforms.uTexel!.value.set(1 / w, 1 / h); }
    const { eye } = this; eye.position.copy(camera.position); eye.quaternion.copy(camera.quaternion); eye.projectionMatrix.copy(camera.projectionMatrix); eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse); eye.updateMatrixWorld();
    const auto = renderer.autoClear; renderer.autoClear = true; const { background, overrideMaterial } = scene; scene.background = null; scene.overrideMaterial = this.blank;
    renderer.setRenderTarget(this.depth); renderer.render(scene, eye); scene.overrideMaterial = overrideMaterial; scene.background = background;
    const u = this.march.uniforms; u.tShadow!.value = map; (u.uShadow!.value as Matrix4).copy(shadow.matrix); (u.uBack!.value as Matrix4).multiplyMatrices(eye.matrixWorld, eye.projectionMatrixInverse); (u.uEye!.value as Vector3).copy(eye.position); u.uTime!.value = time;
    this.quad.material = this.march; renderer.setRenderTarget(this.light); renderer.render(this.stage, this.flat);
    renderer.setRenderTarget(null); renderer.autoClear = auto;
  }
  private ready = false;
  /** Lays it over the finished picture. */
  render(renderer: WebGLRenderer): void { if (!this.ready) return; const auto = renderer.autoClear; renderer.autoClear = false; this.quad.material = this.lay; renderer.render(this.stage, this.flat); renderer.autoClear = auto; }
  dispose(): void { this.depth.depthTexture?.dispose(); this.depth.dispose(); this.light.dispose(); this.blank.dispose(); this.march.dispose(); this.lay.dispose(); this.quad.geometry.dispose(); }
}
