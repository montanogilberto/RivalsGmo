import { Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat, Vector3 } from 'three';

/**
 * How air colours the sky: sunlight scattered once by molecules (Rayleigh: blue most of all, evenly) and by dust and drops
 * (Mie: every colour, mostly forward), followed through a round atmosphere. Worked out here once per level, in a few milliseconds;
 * the shader of the sky only looks it up, so it costs the same on every device, and the haze takes its colours from the same numbers.
 */
export interface Air {
  /** Molecules, for red, green and blue: 1 = like Earth. Other planets have other colours. */
  rayleigh: readonly [number, number, number];
  /** Dust, smoke or drops: 1 = a clear day, 10 = thick. */
  mie: number;
  /** What the dust swallows instead of scattering, for each colour: smoke takes blue and leaves orange. */
  soot?: readonly [number, number, number];
  /** How much the dust throws light forward, 0..0.95: large = a tight halo around the sun. */
  forward?: number;
}
type RGB = [number, number, number];

const GROUND = 6371; const TOP = 6431; // km
const RAYLEIGH = [5.8e-3, 13.5e-3, 33.1e-3] as const; const RAYLEIGH_HEIGHT = 8;
const MIE = 4e-3; const MIE_HEIGHT = 1.2;
const BOUNCES = 0.22;

const exit = (h: number, cos: number, radius: number) => { const b = h * cos; const c = h * h - radius * radius; const q = b * b - c; return q < 0 ? -1 : -b + Math.sqrt(q); };

/** Light that arrives from direction `up` (its height, as a sine) when the sun is `across` it, before the phase of each kind. */
export function scatter(up: number, across: number, sunUp: number, air: Air, steps = 16): { rayleigh: RGB; mie: RGB } {
  const r: RGB = [0, 0, 0]; const m: RGB = [0, 0, 0]; const soot = air.soot ?? [0, 0, 0];
  const start = GROUND + 0.05; const far = exit(start, Math.max(0, up), TOP);
  let depthR = 0; let depthM = 0; let before = 0;
  for (let i = 0; i < steps; i++) {
    // Short steps near the eye, where the air is densest.
    const end = far * ((i + 1) / steps) ** 2; const d = end - before; const s = before + d / 2; before = end;
    const h = Math.sqrt(start * start + s * s + 2 * start * s * Math.max(0, up)); const height = h - GROUND;
    const dr = Math.exp(-height / RAYLEIGH_HEIGHT) * d; const dm = Math.exp(-height / MIE_HEIGHT) * d;
    depthR += dr / 2; depthM += dm / 2;
    const toSun = (start * sunUp + s * across) / h; const way = exit(h, toSun, TOP) / 6;
    let sunR = 0; let sunM = 0;
    for (let k = 0; k < 6; k++) { const t = (k + 0.5) * way; const y = Math.max(0, Math.sqrt(h * h + t * t + 2 * h * t * toSun) - GROUND); sunR += Math.exp(-y / RAYLEIGH_HEIGHT) * way; sunM += Math.exp(-y / MIE_HEIGHT) * way; }
    for (let c = 0; c < 3; c++) {
      const br = RAYLEIGH[c]! * air.rayleigh[c]!; const bm = MIE * air.mie; const ext = bm * (1.1 + soot[c]!);
      const here = Math.exp(-(br * depthR + ext * depthM)); const direct = Math.exp(-(br * sunR + ext * sunM));
      const light = here * (direct * (1 - BOUNCES) + BOUNCES * Math.exp(-(br * 6 + ext * 1)));
      r[c]! += light * br * dr; m[c]! += light * bm * dm;
    }
    depthR += dr / 2; depthM += dm / 2;
  }
  return { rayleigh: r, mie: m };
}
export const phaseRayleigh = (mu: number) => (3 / (16 * Math.PI)) * (1 + mu * mu);
/** Cornette-Shanks. */
export const phaseMie = (mu: number, g: number) => ((3 / (8 * Math.PI)) * (1 - g * g) * (1 + mu * mu)) / ((2 + g * g) * (1 + g * g - 2 * g * mu) ** 1.5);

/** Texels: across = angle around from the sun (0..180 degrees), up = height, finer near the horizon. */
export const LUT = { w: 32, h: 32 } as const;

export class SkyModel {
  readonly rayleigh: DataTexture;
  readonly mie: DataTexture;
  /** Brings the sky to the brightness asked for, whatever its air: worlds choose how bright it looks, not how it gets there. */
  readonly exposure: number;
  readonly forward: number;
  private readonly air: Air;
  private readonly sun: Vector3;
  private readonly light: Color;

  constructor(air: Air, sun: Vector3, light: Color, brightness: number) {
    this.air = air; this.sun = sun.clone().normalize(); this.light = light; this.forward = air.forward ?? 0.76;
    const tables = [new Uint16Array(LUT.w * LUT.h * 4), new Uint16Array(LUT.w * LUT.h * 4)] as const;
    const flat = Math.sqrt(1 - this.sun.y ** 2); let sum = 0; let weight = 0;
    for (let j = 0; j < LUT.h; j++) for (let i = 0; i < LUT.w; i++) {
      const up = ((j + 0.5) / LUT.h) ** 2; const side = Math.sqrt(1 - up * up); const cos = Math.cos(((i + 0.5) / LUT.w) * Math.PI);
      const across = up * this.sun.y + side * flat * cos;
      const s = scatter(up, across, this.sun.y, air); const at = (j * LUT.w + i) * 4;
      for (let c = 0; c < 3; c++) { tables[0][at + c] = DataUtils.toHalfFloat(s.rayleigh[c]!); tables[1][at + c] = DataUtils.toHalfFloat(s.mie[c]!); }
      const w = Math.sqrt((j + 0.5) / LUT.h); const seen = this.blend(s, Math.min(0.9, across));
      sum += (seen[0] * 0.2126 + seen[1] * 0.7152 + seen[2] * 0.0722) * w; weight += w;
    }
    this.exposure = brightness / Math.max(1e-6, sum / weight);
    [this.rayleigh, this.mie] = tables.map((data) => { const t = new DataTexture(data, LUT.w, LUT.h, RGBAFormat, HalfFloatType); t.magFilter = t.minFilter = LinearFilter; t.needsUpdate = true; return t; }) as [DataTexture, DataTexture];
  }
  private blend({ rayleigh: r, mie: m }: ReturnType<typeof scatter>, mu: number): RGB {
    const [pr, pm] = [phaseRayleigh(mu), phaseMie(mu, this.forward)]; const l = this.light;
    return [(r[0] * pr + m[0] * pm) * l.r, (r[1] * pr + m[1] * pm) * l.g, (r[2] * pr + m[2] * pm) * l.b];
  }
  /** The colour of the sky in a direction, without the glare around the sun itself. */
  color(direction: Vector3): Color {
    const d = direction.clone().normalize(); const mu = d.dot(this.sun);
    const [r, g, b] = this.blend(scatter(Math.max(0, d.y), mu, this.sun.y, this.air), Math.min(0.9, mu));
    return new Color(r * this.exposure, g * this.exposure, b * this.exposure);
  }
  dispose(): void { this.rayleigh.dispose(); this.mie.dispose(); }
}
