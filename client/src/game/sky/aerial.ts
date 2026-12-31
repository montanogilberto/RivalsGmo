import { Color, ShaderChunk, ShaderLib, Vector3 } from 'three';
import type { SkyConfig } from './config';
import { scatter, type SkyModel } from './scattering';

/**
 * Air between the eye and things, in place of the flat fog of three.js. Along each line of sight some of the light of the object is lost,
 * blue first, and some sunlight is scattered in: bright and warm towards the sun, bluer away from it, the same as the sky behind.
 * `scene.fog` still says where it begins and ends, and the loss half way is the one it had, so nobody sees further or less than before.
 */
const uniforms = {
  /** What the air adds: evenly, and around the sun. Linear light, as in the sky. */
  uAirEven: { value: new Vector3() }, uAirMie: { value: new Vector3() }, uAirBase: { value: new Vector3() },
  /** How much of each colour is lost, around 1. */
  uAirLoss: { value: new Vector3(1, 1, 1) }, uAirSun: { value: new Vector3(0, 1, 0) },
  /** x: how forward the dust scatters. y: how much of the colour comes from the sky and not from the haze chosen for the world. z: metres in which the air thins to a third. */
  uAirShape: { value: new Vector3(0.76, 0, 60) },
};
type Shader = { uniforms: Record<string, { value: unknown }> };

let installed = false;
function install(): void {
  if (installed) return; installed = true;
  for (const [name, shader] of Object.entries(ShaderLib as unknown as Record<string, Shader>)) if ('fogColor' in shader.uniforms) for (const [k, u] of Object.entries(uniforms)) (ShaderLib as unknown as Record<string, Shader>)[name]!.uniforms[k] = u;
  ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vAirView;\n#endif';
  ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vAirView = mvPosition.xyz;\n#endif';
  ShaderChunk.fog_pars_fragment = /* glsl */`
    #ifdef USE_FOG
      uniform vec3 fogColor; uniform float fogNear, fogFar; varying vec3 vAirView;
      uniform vec3 uAirEven, uAirMie, uAirBase, uAirLoss, uAirSun, uAirShape;
    #endif`;
  ShaderChunk.fog_fragment = /* glsl */`
    #ifdef USE_FOG
      // Near things have no haze, and they are most of the picture: nothing is worked out for them.
      float airFar = length(vAirView); if (airFar > fogNear) { vec3 airDir = (vec4(vAirView / max(airFar, 1e-4), 0.0) * viewMatrix).xyz;
      // Average density along the way, for air that thins with height.
      float airRise = airDir.y * airFar / uAirShape.z; float airDense = exp(-max(cameraPosition.y, 0.0) / uAirShape.z) * (abs(airRise) < 0.01 ? 1.0 : (1.0 - exp(-airRise)) / airRise);
      float airX = (airFar - fogNear) / (fogFar - fogNear);
      vec3 airLeft = exp(-3.0 * airX * airX * min(airDense, 1.5) * uAirLoss);
      float airMu = dot(airDir, uAirSun); float airG = uAirShape.x;
      float airTo = 1.0 + airG * airG - 2.0 * airG * airMu; float airPhase = min(1.6, 0.1193662 * (1.0 - airG * airG) * (1.0 + airMu * airMu) / ((2.0 + airG * airG) * airTo * sqrt(airTo)));
      vec3 airLight = uAirBase + uAirEven * (1.0 + airMu * airMu) + uAirMie * airPhase;
      // The fog is added to the finished picture: its light goes through the same curve as the sky.
      #ifdef TONE_MAPPING
        airLight = toneMapping(airLight);
      #endif
      airLight = mix(fogColor, linearToOutputTexel(vec4(airLight, 1.0)).rgb, uAirShape.y);
      gl_FragColor.rgb = mix(airLight, gl_FragColor.rgb, airLeft); }
    #endif`;
}

/** Before anything of the scene is drawn: each material copies these numbers when it is compiled. */
export function setAerial(sky: SkyConfig, model: SkyModel | null, sun: Vector3, light: Color): void {
  install(); const u = uniforms; const s = sun.clone().normalize(); u.uAirSun.value.copy(s);
  u.uAirLoss.value.set(1, 1, 1); u.uAirShape.value.set(0.76, 0, 60); for (const v of [u.uAirEven, u.uAirMie, u.uAirBase]) v.value.set(0, 0, 0);
  const { air } = sky; if (!air || !model) return;
  // The sky just over the horizon, averaged all around: the direction comes back in the shader through the phases.
  const up = 0.05; const side = Math.sqrt(1 - up * up); const flat = Math.sqrt(1 - s.y ** 2); const n = 12; const even = [0, 0, 0]; const mie = [0, 0, 0];
  for (let i = 0; i < n; i++) { const mu = up * s.y + side * flat * Math.cos(((i + 0.5) / n) * Math.PI); const l = scatter(up, mu, s.y, air); for (let c = 0; c < 3; c++) { even[c]! += l.rayleigh[c]! / n; mie[c]! += l.mie[c]! / n; } }
  const rgb = [light.r, light.g, light.b].map((v) => v * model.exposure);
  u.uAirEven.value.fromArray(even.map((v, c) => v * 0.0596831 * rgb[c]!)); u.uAirMie.value.fromArray(mie.map((v, c) => v * rgb[c]!));
  const base = new Color(sky.gradient?.middle ?? 0); if (sky.horizon) base.add(new Color(sky.horizon.color).multiplyScalar(sky.horizon.strength * 0.7)); u.uAirBase.value.set(base.r, base.g, base.b);
  // Molecules take blue first; dust takes all alike, plus what its soot swallows.
  const loss = [5.8, 13.5, 33.1].map((r, c) => r * air.rayleigh[c]! + 12 * air.mie * (1.1 + (air.soot?.[c] ?? 0))); const mean = (loss[0]! + loss[1]! + loss[2]!) / 3;
  u.uAirLoss.value.fromArray(loss.map((v) => Math.min(1.45, Math.max(0.65, v / mean)))); // Under clouds the sky low down is darker than its air.
  u.uAirShape.value.set(model.forward, 0.65 * (1 - Math.max(0, (sky.clouds?.cover ?? 0) - 0.55) * 2.5), 60);
}
