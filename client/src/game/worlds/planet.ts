import { AdditiveBlending, BackSide, Color, IcosahedronGeometry, Mesh, ShaderMaterial, type Vector3 } from 'three';

const NOISE = /* glsl */`
  float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f *= f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + 1.0), f.x), f.y), f.z); }`;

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
