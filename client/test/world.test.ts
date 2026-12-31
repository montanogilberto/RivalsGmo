import { describe, expect, it } from 'vitest';
import { MAPS, MAP_IDS } from '@asalto/shared';
import { causticPixels, CAUSTIC_MEAN } from '../src/game/caustics';
import { solidBox } from '../src/game/solids';
import { LOOKS } from '../src/game/worlds/looks';
import { land, SEA_LEVEL } from '../src/game/worlds/terrain';

describe('what is seen agrees with the rules', () => {
  it('worn edges never stick out of the solid box, nor take away more than a few centimetres', () => {
    for (const finish of ['stone', 'concrete', 'metal', 'wood', 'snow', 'flesh'] as const) {
      const g = solidBox(finish, 4, 2.6, 1, 10, 0, -3); g.computeBoundingBox(); const b = g.boundingBox!;
      expect(b.min.x).toBeCloseTo(8, 5); expect(b.max.x).toBeCloseTo(12, 5); expect(b.min.y).toBeCloseTo(0, 5); expect(b.max.y).toBeCloseTo(2.6, 5); expect(b.min.z).toBeCloseTo(-3.5, 5); expect(b.max.z).toBeCloseTo(-2.5, 5);
      const p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const gap = Math.min(2 - Math.abs(p.getX(i) - 10), 1.3 - Math.abs(p.getY(i) - 1.3), 0.5 - Math.abs(p.getZ(i) + 3)); expect(gap).toBeGreaterThan(-1e-5); expect(gap).toBeLessThan(0.21); }
    }
  });
  it('the land never rises inside an arena', () => {
    for (const id of MAP_IDS) { const m = MAPS[id]; const r = LOOKS[id].relief; for (let i = 0; i <= 20; i++) for (let k = 0; k <= 20; k++) expect(land(m, r, (i / 10 - 1) * (m.halfX + 1), (k / 10 - 1) * (m.halfZ + 1))).toBe(0); }
  });
  it('the beach goes down into the sea, and only on its side', () => {
    const m = MAPS.playa; const r = LOOKS.playa.relief; for (let x = -100; x <= 100; x += 10) { expect(land(m, r, x, -m.halfZ - 40)).toBeLessThan(SEA_LEVEL); expect(land(m, r, x, m.halfZ + 40)).toBeGreaterThan(SEA_LEVEL); }
  });
  it('caustics gather the light without adding any', () => {
    const p = causticPixels(64); let sum = 0; let top = 0; for (let i = 0; i < p.length; i += 4) { sum += p[i]!; top = Math.max(top, p[i]!); }
    const mean = sum / (p.length / 4) / 255; expect(mean).toBeGreaterThan(CAUSTIC_MEAN * 0.85); expect(mean).toBeLessThanOrEqual(CAUSTIC_MEAN * 1.02); expect(top / 255).toBeGreaterThan(CAUSTIC_MEAN * 2.5);
  });
});
