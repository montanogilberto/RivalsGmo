import { BoxGeometry, CylinderGeometry, ConeGeometry, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, type BufferGeometry } from 'three';
import type { WeaponId } from '@asalto/shared';

/** Weapons look like the animal they are named after. They point at -Z, with the grip at the origin. */
export interface Gun { root: Group; /** Muzzle, and where the other hand holds on. */ muzzle: [number, number, number]; support: [number, number, number]; /** Height of the sights. */ sight: number; /** Part that moves with each shot. */ slide: Group; /** Part that leaves during a reload. */ mag: Group }
const mats = new Map<string, MeshStandardMaterial>();
const mat = (color: number, metal = 0.5, rough = 0.42, glow = 0) => { const k = `${color},${metal},${rough},${glow}`; let m = mats.get(k); if (!m) mats.set(k, m = new MeshStandardMaterial({ color, metalness: metal, roughness: rough, emissive: color, emissiveIntensity: glow })); return m; };

export function buildGun(id: WeaponId, team: number): Gun {
  const root = new Group(); const slide = new Group(); const mag = new Group(); root.add(slide, mag);
  const add = (g: BufferGeometry, m: MeshStandardMaterial, x: number, y: number, z: number, to: Group = root) => { const o = new Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; to.add(o); return o; };
  const box = (w: number, h: number, d: number, m: MeshStandardMaterial, x: number, y: number, z: number, to?: Group) => add(new BoxGeometry(w, h, d), m, x, y, z, to);
  const tube = (r: number, l: number, m: MeshStandardMaterial, x: number, y: number, z: number, to?: Group, r2 = r) => { const o = add(new CylinderGeometry(r2, r, l, 14), m, x, y, z, to); o.rotation.x = -Math.PI / 2; return o; };
  const grip = (m: MeshStandardMaterial) => { const g = box(0.042, 0.13, 0.055, m, 0, -0.055, 0.01); g.rotation.x = 0.28; };
  const dark = mat(0x23262b, 0.6, 0.45); const steel = mat(0x8c949b, 0.85, 0.3); const accent = mat(team, 0.2, 0.4, 0.45);
  switch (id) {
    case 'cenzontle': { // mockingbird: grey, with white bars on the wing
      const grey = mat(0x6d7884, 0.35, 0.5); const white = mat(0xe9e6da, 0.1, 0.6);
      box(0.06, 0.085, 0.36, grey, 0, 0.055, -0.1); box(0.052, 0.06, 0.26, grey, 0, 0.05, -0.38); for (let i = 0; i < 4; i++) box(0.064, 0.05, 0.018, white, 0, 0.05, -0.29 - i * 0.05);
      tube(0.012, 0.24, steel, 0, 0.06, -0.6); tube(0.019, 0.07, dark, 0, 0.06, -0.72); box(0.02, 0.022, 0.42, dark, 0, 0.108, -0.2);
      box(0.045, 0.1, 0.05, grey, 0, 0.03, 0.27); box(0.04, 0.035, 0.24, dark, 0, 0.055, 0.16); grip(dark);
      add(new TorusGeometry(0.022, 0.005, 6, 16), dark, 0, 0.142, -0.08); add(new SphereGeometry(0.004, 6, 6), accent, 0, 0.142, -0.08); box(0.012, 0.03, 0.05, dark, 0, 0.115, -0.08);
      const m = box(0.036, 0.17, 0.065, dark, 0, -0.07, -0.16, mag); m.rotation.x = -0.22; box(0.038, 0.02, 0.068, accent, 0, -0.15, -0.178, mag); box(0.066, 0.02, 0.05, steel, 0, 0.075, -0.02, slide);
      grip(dark); return { root, slide, mag, muzzle: [0, 0.06, -0.77], support: [0, 0.01, -0.38], sight: 0.142 };
    }
    case 'mapache': { // raccoon: rings along the tail
      const fur = mat(0x5c5a58, 0.2, 0.7); const wood = mat(0x5d3b22, 0, 0.6);
      box(0.06, 0.09, 0.26, fur, 0, 0.05, -0.08); tube(0.021, 0.52, steel, 0, 0.075, -0.45); tube(0.019, 0.44, dark, 0, 0.03, -0.42);
      for (let i = 0; i < 5; i++) tube(0.03, 0.028, i % 2 ? fur : dark, 0, 0.03, -0.3 - i * 0.034, slide); tube(0.028, 0.03, accent, 0, 0.075, -0.69);
      const s = box(0.045, 0.1, 0.26, wood, 0, 0.0, 0.2); s.rotation.x = -0.18; grip(wood); box(0.02, 0.05, 0.04, fur, 0.02, 0.11, 0.0).rotation.z = -0.3; box(0.02, 0.05, 0.04, fur, -0.02, 0.11, 0.0).rotation.z = 0.3;
      return { root, slide, mag, muzzle: [0, 0.075, -0.72], support: [0, 0.0, -0.37], sight: 0.115 };
    }
    case 'tecolote': { // owl: two big eyes behind the scope
      const feather = mat(0x7a5534, 0.05, 0.7); const pale = mat(0xc9ab7c, 0.05, 0.7);
      box(0.055, 0.075, 0.5, feather, 0, 0.035, -0.12); tube(0.013, 0.62, steel, 0, 0.065, -0.68); tube(0.024, 0.1, dark, 0, 0.065, -1.0);
      for (let i = 0; i < 6; i++) box(0.058, 0.012, 0.03, pale, 0, 0.02 + (i % 2) * 0.02, -0.33 + i * 0.05); const s = box(0.045, 0.12, 0.26, feather, 0, 0.0, 0.25); s.rotation.x = -0.1; grip(feather);
      tube(0.026, 0.24, dark, 0, 0.14, -0.1); tube(0.034, 0.05, dark, 0, 0.14, -0.23); tube(0.03, 0.008, accent, 0, 0.14, -0.257); box(0.014, 0.05, 0.03, dark, 0, 0.1, -0.03); box(0.014, 0.05, 0.03, dark, 0, 0.1, -0.17);
      const bolt = tube(0.007, 0.06, steel, 0.05, 0.06, 0.05, slide); bolt.rotation.set(0, 0, Math.PI / 2); add(new SphereGeometry(0.013, 8, 8), steel, 0.082, 0.06, 0.05, slide); box(0.036, 0.07, 0.08, dark, 0, -0.03, -0.17, mag);
      return { root, slide, mag, muzzle: [0, 0.065, -1.06], support: [0, 0.0, -0.36], sight: 0.14 };
    }
    case 'colibri': { // hummingbird: a long thin beak, green and magenta
      const green = mat(0x118a68, 0.75, 0.25); const pink = mat(0xd4317f, 0.6, 0.3);
      box(0.032, 0.036, 0.2, green, 0, 0.055, -0.07, slide); box(0.028, 0.026, 0.16, dark, 0, 0.026, -0.06); tube(0.0085, 0.12, steel, 0, 0.055, -0.22, undefined, 0.005); box(0.034, 0.014, 0.06, pink, 0, 0.034, -0.12);
      for (let i = 0; i < 3; i++) box(0.034, 0.028, 0.006, dark, 0, 0.056, 0.005 + i * 0.012, slide); box(0.006, 0.012, 0.006, accent, 0, 0.079, -0.16, slide); grip(pink); box(0.03, 0.02, 0.045, dark, 0, -0.118, 0.03, mag);
      return { root, slide, mag, muzzle: [0, 0.055, -0.29], support: [0, -0.05, 0.03], sight: 0.082 };
    }
    case 'abejorro': { // bumblebee: stripes, and short wings for a stock
      const yellow = mat(0xf2b41b, 0.15, 0.5); const black = mat(0x1b1a1c, 0.3, 0.5);
      for (let i = 0; i < 6; i++) tube(0.036 - Math.abs(i - 2.5) * 0.002, 0.045, i % 2 ? yellow : black, 0, 0.05, 0.06 - i * 0.045, i === 0 ? slide : undefined); tube(0.012, 0.09, dark, 0, 0.05, -0.23);
      const wing = mat(0xbfe3ea, 0.1, 0.2); box(0.004, 0.05, 0.14, wing, 0.03, 0.08, 0.13).rotation.y = 0.18; box(0.004, 0.05, 0.14, wing, -0.03, 0.08, 0.13).rotation.y = -0.18;
      grip(black); box(0.03, 0.15, 0.04, black, 0, -0.06, -0.09, mag); box(0.032, 0.015, 0.042, accent, 0, -0.14, -0.09, mag); box(0.008, 0.018, 0.008, accent, 0, 0.094, -0.15);
      return { root, slide, mag, muzzle: [0, 0.05, -0.29], support: [0, -0.02, -0.15], sight: 0.105 };
    }
    case 'obsidiana': { // volcanic glass set in carved wood
      const glass = mat(0x15121f, 0.9, 0.08); const wood = mat(0x7a3f1d, 0, 0.6); const h = tube(0.018, 0.16, wood, 0, 0, 0); h.rotation.x = -Math.PI / 2; for (let i = 0; i < 3; i++) add(new TorusGeometry(0.019, 0.005, 6, 12), accent, 0, 0, 0.04 - i * 0.03);
      box(0.018, 0.05, 0.42, wood, 0, 0, -0.28); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const b = add(new ConeGeometry(0.036, 0.05, 4), glass, 0, s * 0.043, -0.12 - i * 0.066); b.scale.x = 0.25; b.rotation.x = s > 0 ? 0 : Math.PI; } const tip = add(new ConeGeometry(0.036, 0.1, 4), glass, 0, 0, -0.53); tip.rotation.x = -Math.PI / 2; tip.scale.x = 0.3;
      return { root, slide, mag, muzzle: [0, 0, -0.5], support: [0, 0, 0.05], sight: 0.1 };
    }
    default: { const p = buildPinata(); p.position.y = 0.06; root.add(p); return { root, slide, mag, muzzle: [0, 0.06, -0.1], support: [-0.06, 0.02, 0], sight: 0.2 }; }
  }
}
/** The seven-pointed star of every party. */
export function buildPinata(): Group {
  const g = new Group(); const colors = [0xe6338b, 0xffb020, 0x1fc8a5, 0x7b4be0, 0xff5a3c, 0x2f8fe8, 0xb7e334]; const core = new Mesh(new IcosahedronGeometry(0.07, 1), mat(0xffd23f, 0, 0.8, 0.15)); g.add(core);
  colors.forEach((c, i) => { const y = 1 - (2 * (i + 0.5)) / 7; const r = Math.sqrt(1 - y * y); const a = i * 2.4; const cone = new Mesh(new ConeGeometry(0.032, 0.1, 7), mat(c, 0, 0.7, 0.2)); cone.position.set(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(0.1); cone.quaternion.setFromUnitVectors(cone.up, cone.position.clone().normalize()); g.add(cone); });
  g.traverse((o) => { o.castShadow = true; }); return g;
}
