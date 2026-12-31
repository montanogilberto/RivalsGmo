import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, TorusGeometry, type BufferGeometry, type Material, type Scene } from 'three';
import type { ArenaMap, KitKind } from '@asalto/shared';

const COLORS: Readonly<Record<KitKind, number>> = { medkit: 0x0fc850, sphere: 0x10c890 };
const glowing = (color: number, glow: number) => new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.5 });

/** The medkits (a cross) and healing spheres (a cross in a bubble) of the arena, drawn as in Super GMO. The ring stays while one is on its way back. */
export class Kits {
  private readonly list: { icon: Group; ring: MeshBasicMaterial; phase: number }[];
  constructor(scene: Scene, map: ArenaMap) {
    this.list = map.kits.map((k) => {
      const root = new Group(); root.position.set(k.x, 0, k.z); const icon = new Group(); root.add(icon); scene.add(root);
      const part = (to: Group, g: BufferGeometry, m: Material) => { const o = new Mesh(g, m); to.add(o); return o; };
      const sphere = k.kind === 'sphere'; const [long, thick] = sphere ? [0.36, 0.11] : [0.55, 0.18];
      const cross = sphere ? glowing(0xffffff, 0.6) : glowing(COLORS.medkit, 0.45);
      for (const g of [new BoxGeometry(long, thick, thick), new BoxGeometry(thick, long, thick)]) part(icon, g, cross).castShadow = true;
      if (sphere) part(icon, new SphereGeometry(0.36, 18, 12), new MeshStandardMaterial({ color: COLORS.sphere, emissive: COLORS.sphere, emissiveIntensity: 0.35, transparent: true, opacity: 0.35, depthWrite: false }));
      const ring = new MeshBasicMaterial({ color: COLORS[k.kind], transparent: true, toneMapped: false });
      const base = part(root, new TorusGeometry(0.5, 0.04, 6, 24), ring); base.position.y = 0.06; base.rotation.x = Math.PI / 2;
      return { icon, ring, phase: k.x };
    });
  }
  /** `there`: one bit per kit, from the state. */
  update(time: number, there: number): void {
    this.list.forEach(({ icon, ring, phase }, i) => {
      icon.visible = (there & (1 << i)) !== 0; ring.opacity = icon.visible ? 1 : 0.25;
      icon.rotation.y = time * 2; icon.position.y = 0.75 + Math.sin(time * 3 + phase) * 0.1;
    });
  }
}
