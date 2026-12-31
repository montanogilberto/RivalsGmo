/**
 * Noise for terrain and scenery. Only whole-number hashing and basic arithmetic, which every browser computes to the last bit:
 * `Math.sin` and friends may differ between them, and then two players would not see the same place.
 */
export function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Smooth noise, 0..1, with one feature per unit. */
export function noise2(x: number, y: number, seed: number): number {
  const xi = Math.floor(x); const yi = Math.floor(y);
  const u = fade(x - xi); const v = fade(y - yi);
  const a = hash2(xi, yi, seed); const b = hash2(xi + 1, yi, seed); const c = hash2(xi, yi + 1, seed); const d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function noise3(x: number, y: number, z: number, seed: number): number {
  const zi = Math.floor(z);
  const a = noise2(x, y, seed + zi * 7919); const b = noise2(x, y, seed + (zi + 1) * 7919);
  return a + (b - a) * fade(z - zi);
}
/** Several sizes of noise added up, 0..1. */
export function fbm2(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0; let amp = 0.5; let total = 0;
  for (let i = 0; i < octaves; i++) { sum += noise2(x, y, seed + i * 101) * amp; total += amp; amp *= 0.5; x *= 2.03; y *= 2.03; }
  return sum / total;
}
/** Sharp crests with round valleys, 0..1. */
export function ridge2(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0; let amp = 0.5; let total = 0;
  for (let i = 0; i < octaves; i++) { const n = 1 - Math.abs(noise2(x, y, seed + i * 131) * 2 - 1); sum += n * n * amp; total += amp; amp *= 0.5; x *= 2.03; y *= 2.03; }
  return sum / total;
}

export function seededRandom(seed: number): () => number {
  let s = (seed * 48271) % 2147483647 || 1;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}
