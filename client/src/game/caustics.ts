import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';

const PIXELS = 256;
/** Average of the texture: surfaces keep their brightness, the light only gathers in some places and leaves others. */
export const CAUSTIC_MEAN = 0.2;
/**
 * The net of light at the bottom of water. Really traced: a grid of rays goes down through a rippled surface, each one is bent by the slope
 * where it enters, and the brightness of a place is how many land there. The ripples repeat, so the texture does too.
 */
export function causticPixels(n = PIXELS): Uint8Array<ArrayBuffer> {
  const waves = Array.from({ length: 14 }, (_, i) => { const a = i * 2.4; const k = 2 + (i % 5) * 1.3; return { x: Math.round(Math.cos(a) * k), y: Math.round(Math.sin(a) * k), phase: i * 1.7 }; }).filter((w) => w.x || w.y);
  const light = new Float32Array(n * n); const rays = 3; const count = n * rays; const cell = (v: number) => ((v % n) + n) % n;
  for (let j = 0; j < count; j++) for (let i = 0; i < count; i++) {
    const u = i / count; const v = j / count; let sx = 0; let sy = 0;
    for (const w of waves) { const k2 = w.x * w.x + w.y * w.y; const c = Math.cos((u * w.x + v * w.y) * Math.PI * 2 + w.phase) / Math.sqrt(k2); sx += c * w.x; sy += c * w.y; }
    const x = (u - sx * 0.0125) * n; const y = (v - sy * 0.0125) * n; const x0 = Math.floor(x); const y0 = Math.floor(y); const fx = x - x0; const fy = y - y0;
    for (const [dx, dy, a] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]] as const) { const at = cell(y0 + dy) * n + cell(x0 + dx); light[at]! += a / (rays * rays); }
  }
  const out = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const v = Math.min(255, light[i]! * CAUSTIC_MEAN * 255); out.fill(v, i * 4, i * 4 + 4); } return out;
}
export function causticTexture(anisotropy: number): DataTexture {
  const t = new DataTexture(causticPixels(), PIXELS, PIXELS, RGBAFormat); t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(4, anisotropy); t.needsUpdate = true; return t;
}
