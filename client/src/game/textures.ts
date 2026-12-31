/**
 * Surface detail made in code: nothing to download, and every texture repeats without a seam.
 * One texture holds everything a surface needs: RG = normal, B = roughness, A = brightness (0.5 = unchanged).
 * The strongest devices get a second one: R = height, G = how open (ambient occlusion), B = metal (1 = bare, 0 = rust or dirt), A = glow.
 * All of it is data, not colour, so neither is marked as sRGB; colours come from the materials.
 */
export const SURFACE_KINDS = ['dirt', 'grass', 'moss', 'bark', 'wood', 'stone', 'sand', 'snow', 'metal', 'asphalt', 'flesh', 'mud', 'ice', 'lava', 'concrete', 'coral', 'waves', 'rock'] as const;
export type SurfaceKind = (typeof SURFACE_KINDS)[number];

const hash = (x: number, y: number, s: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const wrap = (i: number, n: number) => ((i % n) + n) % n;
const fade = (t: number) => t * t * (3 - 2 * t);
const step = (a: number, b: number, x: number) => fade(Math.min(1, Math.max(0, (x - a) / (b - a))));

/** Smooth noise, 0..1, over u, v in 0..1; repeats after `nu` x `nv` cells. */
function noise(u: number, v: number, nu: number, nv: number, seed: number): number {
  const x = u * nu; const y = v * nv;
  const xi = Math.floor(x); const yi = Math.floor(y);
  const fx = fade(x - xi); const fy = fade(y - yi);
  const x0 = wrap(xi, nu); const x1 = wrap(xi + 1, nu); const y0 = wrap(yi, nv); const y1 = wrap(yi + 1, nv);
  const a = hash(x0, y0, seed); const b = hash(x1, y0, seed); const c = hash(x0, y1, seed); const d = hash(x1, y1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(u: number, v: number, nu: number, nv: number, octaves: number, seed: number): number {
  let sum = 0; let amp = 0.5; let total = 0;
  for (let i = 0; i < octaves; i++) { sum += noise(u, v, nu << i, nv << i, seed + i) * amp; total += amp; amp *= 0.55; }
  return sum / total;
}
/** Distance to the nearest and second nearest scattered point, in cells. */
function cells(u: number, v: number, n: number, seed: number): { near: number; second: number; id: number } {
  const x = u * n; const y = v * n; const xi = Math.floor(x); const yi = Math.floor(y);
  let near = 9; let second = 9; let id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = wrap(xi + i, n); const cy = wrap(yi + j, n);
    const d = Math.sqrt((xi + i + hash(cx, cy, seed) - x) ** 2 + (yi + j + hash(cx, cy, seed + 1) - y) ** 2);
    if (d < near) { second = near; near = d; id = hash(cx, cy, seed + 2); } else if (d < second) second = d;
  }
  return { near, second, id };
}

interface Texel { height: number; tone: number; rough: number; metal?: number; glow?: number }
/** `relief` is how strongly height turns into slope. */
const RECIPES: Record<Exclude<SurfaceKind, 'grass'>, { relief: number; at(u: number, v: number): Texel }> = {
  dirt: { relief: 5, at(u, v) {
    const soil = fbm(u, v, 13, 13, 5, 11);
    const c = cells(u + (noise(u, v, 40, 40, 7) - 0.5) * 0.02, v, 15, 31);
    const size = Math.max(0, c.id - 0.78) * 1.5; // most cells have no pebble, the rest vary in size
    const pebble = size > 0 ? 1 - step(size * 0.5, size, c.near) : 0;
    return { height: soil * 0.75 + pebble * 0.25, tone: soil + pebble * (hash(Math.floor(c.id * 9999), 1, 9) - 0.45) * 0.4, rough: 0.95 - pebble * 0.2 };
  } },
  moss: { relief: 5, at(u, v) {
    const lumps = 1 - Math.min(1, cells(u + noise(u, v, 9, 9, 5) * 0.03, v, 15, 51).near);
    const fuzz = fbm(u, v, 34, 34, 3, 61);
    return { height: lumps * 0.6 + fuzz * 0.4, tone: lumps * 0.55 + fuzz * 0.6, rough: 0.97 };
  } },
  bark: { relief: 7, at(u, v) {
    const bend = (fbm(u, v, 4, 4, 3, 71) - 0.5) * 0.16;
    const ridge = 1 - Math.abs(noise(u + bend, v, 11, 3, 81) * 2 - 1);
    const plate = Math.min(1, ridge * 1.25) * (0.7 + 0.3 * step(0.25, 0.5, noise(u + bend, v, 9, 12, 91)));
    const fine = fbm(u, v, 40, 10, 3, 95);
    return { height: plate * 0.8 + fine * 0.2, tone: plate * 0.75 + fine * 0.35, rough: 0.98 - plate * 0.14 };
  } },
  wood: { relief: 4, at(u, v) {
    const row = Math.floor(v * 4); const inRow = v * 4 - row;
    const gap = Math.min(inRow, 1 - inRow);
    const shade = hash(row, 3, 101);
    const lines = fbm(u + shade, v + (noise(u, v, 5, 8, 103) - 0.5) * 0.02, 3, 48, 3, 107);
    const crack = step(0.72, 0.8, noise(u + shade, v, 5, 56, 109));
    const board = step(0.015, 0.07, gap);
    return { height: board * 0.75 + lines * 0.25 - crack * 0.18, tone: (0.35 + lines * 0.6 + shade * 0.25 - crack * 0.3) * (0.25 + 0.75 * board), rough: 0.72 + lines * 0.25 };
  } },
  stone: { relief: 5, at(u, v) {
    const c = cells(u + (fbm(u, v, 5, 5, 3, 121) - 0.5) * 0.14, v + (fbm(u, v, 5, 5, 3, 131) - 0.5) * 0.14, 4, 141);
    const crack = 1 - step(0.01, 0.07, c.second - c.near);
    const grain = fbm(u, v, 9, 9, 5, 151);
    return { height: grain * 0.6 - crack * 0.35 + c.id * 0.1, tone: grain * 0.9 - crack * 0.35 + c.id * 0.2, rough: 0.9 - grain * 0.15 };
  } },
  /** Wind ripples. */
  sand: { relief: 5, at(u, v) {
    const bend = (fbm(u, v, 3, 3, 3, 171) - 0.5) * 0.22;
    const ripple = 0.5 + 0.5 * Math.sin((v + bend) * Math.PI * 2 * 18);
    const grains = fbm(u, v, 60, 60, 3, 181);
    return { height: ripple * 0.7 + grains * 0.3, tone: ripple * 0.5 + grains * 0.5 + fbm(u, v, 5, 5, 3, 185) * 0.6, rough: 0.96 };
  } },
  /** Soft drifts with sparkling crystals. */
  snow: { relief: 4, at(u, v) {
    const drift = fbm(u, v, 6, 6, 4, 191);
    const fine = noise(u, v, 90, 90, 197);
    return { height: drift * 0.85 + fine * 0.15, tone: drift * 0.7 + fine * 0.2, rough: 0.9 - (noise(u, v, 128, 128, 199) > 0.86 ? 0.5 : 0) };
  } },
  /** Riveted plates, scratched. */
  metal: { relief: 3, at(u, v) {
    const x = u * 2; const y = v * 2; const fx = x - Math.floor(x); const fy = y - Math.floor(y);
    const gap = Math.min(fx, 1 - fx, fy, 1 - fy);
    const plate = step(0.006, 0.022, gap);
    const cx = Math.min(fx, 1 - fx) - 0.07; const cy = Math.min(fy, 1 - fy) - 0.07;
    const rivet = 1 - step(0.012, 0.02, Math.hypot(cx, cy));
    const own = hash(Math.floor(x), Math.floor(y), 201);
    const scratch = fbm(u, v, 4, 90, 3, 203); const rust = step(0.55, 0.8, fbm(u, v, 7, 7, 4, 207));
    return { height: plate * 0.7 + rivet * 0.3 - rust * 0.05, tone: plate * 0.7 + own * 0.25 + scratch * 0.4 - rust * 0.45 + rivet * 0.2, rough: 0.42 + scratch * 0.2 + rust * 0.4, metal: 1 - rust };
  } },
  asphalt: { relief: 4, at(u, v) {
    const grit = cells(u, v, 64, 211);
    const c = cells(u + (fbm(u, v, 6, 6, 3, 213) - 0.5) * 0.12, v + (fbm(u, v, 6, 6, 3, 215) - 0.5) * 0.12, 3, 217);
    const crack = (1 - step(0.004, 0.022, c.second - c.near)) * step(0.4, 0.6, noise(u, v, 4, 4, 219));
    const stain = fbm(u, v, 4, 4, 4, 221);
    return { height: (1 - grit.near) * 0.6 - crack * 0.6, tone: grit.id * 0.35 + stain * 0.7 - crack * 0.7, rough: 0.95 - step(0.6, 0.8, stain) * 0.3 };
  } },
  /** Veins and pores. */
  flesh: { relief: 6, at(u, v) {
    const c = cells(u + (fbm(u, v, 4, 4, 3, 231) - 0.5) * 0.2, v + (fbm(u, v, 4, 4, 3, 233) - 0.5) * 0.2, 7, 235);
    const web = 1 - step(0.02, 0.2, c.second - c.near);
    const lump = 1 - Math.min(1, c.near); const fuzz = fbm(u, v, 24, 24, 3, 237);
    return { height: lump * 0.5 + web * 0.35 + fuzz * 0.15, tone: lump * 0.4 + web * 0.45 + fuzz * 0.4, rough: 0.7 - web * 0.35 };
  } },
  /** Trodden wet earth: smooth, shiny hollows between rough lumps. */
  mud: { relief: 5, at(u, v) {
    const lumps = fbm(u + (noise(u, v, 6, 6, 301) - 0.5) * 0.06, v, 9, 9, 5, 303);
    const pressed = step(0.42, 0.62, fbm(u, v, 5, 5, 3, 307));
    const c = cells(u, v, 19, 309); const stone = c.id > 0.9 ? 1 - step(0.12, 0.26, c.near) : 0;
    const height = lumps * (0.35 + pressed * 0.55) + stone * 0.3;
    const water = 1 - step(0.2, 0.36, height);
    return { height: Math.max(height, 0.24), tone: height * 0.9 - water * 0.12 + stone * 0.2, rough: 0.86 - water * 0.68 + stone * 0.05 };
  } },
  /** Clear ice with cracks and trapped air. */
  ice: { relief: 2.2, at(u, v) {
    const bend = (fbm(u, v, 4, 4, 3, 321) - 0.5) * 0.18;
    const c = cells(u + bend, v - bend, 4, 323); const d = cells(u - bend, v + bend, 9, 325);
    const crack = 1 - step(0.004, 0.035, c.second - c.near); const fine = (1 - step(0.002, 0.03, d.second - d.near)) * 0.5;
    const cloud = fbm(u, v, 5, 5, 4, 327); const frost = step(0.58, 0.8, fbm(u, v, 13, 13, 3, 329));
    return { height: 0.5 + cloud * 0.25 - crack * 0.3 + frost * 0.12, tone: cloud * 0.7 + crack * 0.6 + fine * 0.5 + frost * 0.4, rough: 0.1 + frost * 0.5 + crack * 0.25 };
  } },
  /** Crust of cooled lava; what is still molten shows through the cracks, which are its darkest tone. */
  lava: { relief: 7, at(u, v) {
    const warp = (fbm(u, v, 5, 5, 3, 341) - 0.5) * 0.2; const c = cells(u + warp, v - warp, 5, 343);
    const edge = c.second - c.near; const open = step(0.42, 0.62, noise(u, v, 4, 4, 345));
    const crack = (1 - step(0.02, 0.11, edge)) * open; const crust = fbm(u, v, 14, 14, 4, 347);
    return { height: crust * 0.45 + step(0, 0.35, edge) * 0.45 - crack * 0.4, tone: 0.55 + crust * 0.5 - crack * 1.6, rough: 0.94 - crust * 0.2, glow: crack };
  } },
  /** Cast in panels, stained, with small holes left by air. */
  concrete: { relief: 3, at(u, v) {
    const x = u * 2; const y = v * 2; const fx = x - Math.floor(x); const fy = y - Math.floor(y);
    const seam = step(0.003, 0.012, Math.min(fx, 1 - fx, fy, 1 - fy));
    const c = cells(u, v, 26, 361); const hole = c.id > 0.8 ? 1 - step(0.06, 0.13, c.near) : 0;
    const grain = fbm(u, v, 30, 30, 3, 363); const stain = fbm(u, v, 4, 9, 4, 365); const run = step(0.6, 0.85, noise(u, v, 22, 2, 367)) * 0.35;
    return { height: seam * 0.6 + grain * 0.18 - hole * 0.35, tone: seam * 0.4 + grain * 0.35 + stain * 0.9 - hole * 0.4 - run, rough: 0.88 - stain * 0.12 };
  } },
  /** Bare cliff: layers of different hardness, broken along ragged ledges, with few long cracks. */
  rock: { relief: 7, at(u, v) {
    const bend = (fbm(u, v, 3, 3, 4, 401) - 0.5) * 0.3; const level = (v + bend) * 9; const layer = Math.floor(level); const inside = level - layer;
    const hard = hash(((layer % 9) + 9) % 9, 7, 403); const ledge = step(0, 0.22, inside) * (0.55 + hard * 0.45);
    const lumps = fbm(u, v, 7, 9, 5, 405); const grain = fbm(u, v, 34, 34, 3, 407); const split = 1 - Math.abs(noise(u + bend * 0.4, v, 7, 2, 409) * 2 - 1); const crack = step(0.95, 0.995, split) * step(0.45, 0.6, noise(u, v, 5, 5, 411));
    return { height: ledge * 0.35 + lumps * 0.5 + grain * 0.15 - crack * 0.25, tone: lumps * 0.8 + hard * 0.35 + ledge * 0.25 + grain * 0.35 - crack * 0.5, rough: 0.95 - lumps * 0.12 };
  } },
  /** Water seen from above: round troughs between crests. Two copies slide over each other. */
  waves: { relief: 9, at(u, v) {
    const bend = (fbm(u, v, 3, 3, 2, 391) - 0.5) * 0.25; const swell = 1 - Math.abs(noise(u + bend, v, 5, 7, 393) * 2 - 1); const chop = 1 - Math.abs(noise(u, v + bend, 13, 17, 395) * 2 - 1);
    return { height: swell * 0.7 + chop * 0.3, tone: swell * 0.6 + chop * 0.5, rough: 0.12 };
  } },
  /** Pores and winding ridges. */
  coral: { relief: 6, at(u, v) {
    const w = noise(u, v, 12, 12, 381) * 0.05; const c = cells(u + w, v - w, 16, 383); const ridge = 1 - Math.abs(noise(u + w * 2, v, 10, 10, 385) * 2 - 1);
    const pore = 1 - step(0.12, 0.42, c.near);
    return { height: ridge * 0.6 + 0.4 - pore * 0.55, tone: ridge * 0.6 + 0.4 - pore * 0.7 + fbm(u, v, 5, 5, 3, 387) * 0.3, rough: 0.82 + pore * 0.1 };
  } },
};

/** One number per pixel and property: far faster than one object per pixel. */
interface Layers { height: Float32Array; tone: Float32Array; rough: Float32Array; metal: Float32Array; glow: Float32Array }

/** Grass is drawn blade by blade. */
function drawGrass(n: number, { height, tone, rough }: Pick<Layers, 'height' | 'tone' | 'rough'>): void {
  height.fill(0); tone.fill(0.05); rough.fill(0.95);
  const blades = 5200;
  for (let b = 0; b < blades; b++) {
    const layer = b / blades;
    const a = hash(b, 1, 161) * Math.PI * 2; const len = n * (0.035 + hash(b, 2, 161) * 0.05); const wide = n / 512 * (1.3 + hash(b, 3, 161));
    const x0 = hash(b, 4, 161) * n; const y0 = hash(b, 5, 161) * n; const bend = (hash(b, 6, 161) - 0.5) * 1.2; const own = hash(b, 7, 161);
    for (let s = 0; s <= len; s += 0.6) {
      const k = s / len; const dir = a + bend * k; const cos = Math.cos(dir); const sin = Math.sin(dir);
      const x = x0 + cos * s; const y = y0 + sin * s; const w = wide * (1 - k * 0.85);
      for (let o = -Math.ceil(w); o <= Math.ceil(w); o++) {
        if (Math.abs(o) > w + 0.3) continue;
        const i = wrap(Math.round(y + cos * o), n) * n + wrap(Math.round(x - sin * o), n);
        height[i] = 0.25 + layer * 0.5 + (1 - Math.abs(o) / (w + 1)) * 0.25; tone[i] = 0.2 + layer * 0.35 + own * 0.3 + k * 0.15; rough[i] = 0.8;
      }
    }
  }
}

export type PaintKind = SurfaceKind;
/** `more`: the second texture. */
export interface Painted { main: Uint8Array<ArrayBuffer>; more: Uint8Array<ArrayBuffer> | null }
export const paintPixels = (kind: PaintKind, n: number, more = false): Painted => surfacePixels(kind, n, more);

/** Average over a square of `2r + 1` pixels that wraps around, in two passes whose cost does not depend on `r`. */
function blur(from: Float32Array, n: number, r: number): Float32Array {
  const pass = (src: Float32Array, at: (line: number, i: number) => number) => {
    const out = new Float32Array(src.length);
    for (let l = 0; l < n; l++) {
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += src[at(l, wrap(i, n))]!;
      for (let i = 0; i < n; i++) { out[at(l, i)] = sum / (2 * r + 1); sum += src[at(l, wrap(i + r + 1, n))]! - src[at(l, wrap(i - r, n))]!; }
    }
    return out;
  };
  return pass(pass(from, (l, i) => l * n + i), (l, i) => i * n + l);
}

/** The pixels of one surface, `n` x `n`, RGBA. Takes a while: normally runs in `textures.worker.ts`. */
export function surfacePixels(kind: SurfaceKind, n: number, more = false): Painted {
  const layer = () => new Float32Array(n * n);
  const { height, tone, rough, metal, glow }: Layers = { height: layer(), tone: layer(), rough: layer(), metal: layer().fill(1), glow: layer() };
  if (kind === 'grass') drawGrass(n, { height, tone, rough });
  else {
    const { at } = RECIPES[kind];
    for (let i = 0; i < n * n; i++) { const t = at((i % n) / n, Math.floor(i / n) / n); height[i] = t.height; tone[i] = t.tone; rough[i] = t.rough; if (t.metal !== undefined) metal[i] = t.metal; if (t.glow !== undefined) glow[i] = t.glow; }
  }
  const k = (kind === 'grass' ? 3 : RECIPES[kind].relief) * n / 512;

  // Same average brightness and contrast for all, so a texture never changes the colour of its material, only breaks it up.
  let mean = 0; for (const t of tone) mean += t; mean /= tone.length;
  let dev = 0; for (const t of tone) dev += (t - mean) ** 2; dev = Math.sqrt(dev / tone.length) || 1;

  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const row = y * n; const i = row + x;
    const dx = (height[row + wrap(x - 1, n)]! - height[row + wrap(x + 1, n)]!) * k;
    const dy = (height[wrap(y - 1, n) * n + x]! - height[wrap(y + 1, n) * n + x]!) * k;
    const l = Math.sqrt(dx * dx + dy * dy + 1);
    data[i * 4] = (dx / l) * 127 + 128;
    data[i * 4 + 1] = (dy / l) * 127 + 128;
    data[i * 4 + 2] = Math.min(1, Math.max(0, rough[i]!)) * 255;
    data[i * 4 + 3] = Math.min(255, Math.max(0, (0.5 + ((tone[i]! - mean) / dev) * 0.15) * 255));
  }
  if (!more) return { main: data, more: null };

  let low = Infinity; let high = -Infinity; for (const h of height) { if (h < low) low = h; if (h > high) high = h; }
  const span = high - low || 1;
  // A pixel lower than what surrounds it, near or further away, gets less light from the sky.
  const near = blur(height, n, Math.max(1, n >> 7)); const wide = blur(height, n, Math.max(2, n >> 5));
  const extra = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const h = height[i]!; const sunk = Math.max(0, near[i]! - h) * 1.6 + Math.max(0, wide[i]! - h) * 1.4;
    extra[i * 4] = ((h - low) / span) * 255;
    extra[i * 4 + 1] = Math.max(0.25, 1 - sunk / span) * 255;
    extra[i * 4 + 2] = Math.min(1, Math.max(0, metal[i]!)) * 255;
    extra[i * 4 + 3] = Math.min(1, Math.max(0, glow[i]!)) * 255;
  }
  return { main: data, more: extra };
}
