import { CanvasTexture, Quaternion, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, MathUtils, Mesh, MeshStandardMaterial, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TorusGeometry, Vector3, type BufferGeometry, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BODY, TEAMS, type CharacterId, type WeaponId } from '@asalto/shared';
import { CharacterRig } from './characters';
import type { Pose } from './interpolation';
import { buildGun, type Gun } from './guns';

const UP = new Vector3(0, 1, 0); const v1 = new Vector3(); const v2 = new Vector3(); const v3 = new Vector3();
/** Two segments that always reach from one point to another; the joint goes towards `hint`. */
class Limb {
  private readonly parts: [Mesh, Mesh]; private readonly half: number;
  constructor(parent: Object3D, length: number, r: number, a: MeshStandardMaterial, b: MeshStandardMaterial) {
    this.half = length / 2; const make = (rad: number, m: MeshStandardMaterial) => { const o = new Mesh(new CapsuleGeometry(rad, this.half - rad * 0.6, 4, 10), m); o.castShadow = true; parent.add(o); return o; }; this.parts = [make(r, a), make(r * 0.82, b)];
  }
  set(from: Vector3, to: Vector3, hint: Vector3): void {
    const line = v1.subVectors(to, from); const d = Math.min(line.length(), this.half * 1.99); line.normalize();
    const out = v2.copy(hint).addScaledVector(line, -hint.dot(line)).normalize(); const joint = v3.copy(from).addScaledVector(line, d / 2).addScaledVector(out, Math.sqrt(Math.max(0, this.half ** 2 - (d / 2) ** 2)));
    const end = line.multiplyScalar(d).add(from);
    for (const [o, a, b] of [[this.parts[0], from, joint], [this.parts[1], joint, end]] as const) { o.position.addVectors(a, b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(UP, v2.subVectors(b, a).normalize()); }
  }
}

const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
const PAINT = [0xe6338b, 0xf7d23e, 0x7b4be0, 0x2f8fe8, 0xff5a3c, 0xb7e334] as const;

/** A fighter with the carved and painted mask of an animal: coyote, owl, deer or rabbit, chosen by its id. Looks at -Z, feet at y = 0. */
export class FighterModel {
  readonly root = new Group();
  private readonly body = new Group(); private readonly torso = new Group(); private readonly head = new Group(); private readonly hands = new Group();
  private readonly arms: [Limb, Limb]; private readonly legs: [Limb, Limb]; private readonly feet: [Mesh, Mesh];
  private gun: Gun; private weapon: WeaponId; private readonly team: number; private readonly materials: MeshStandardMaterial[] = [];
  private cycle = 0; private low = 0; private fall = 0; private kick = 0; private flash = 0; private last: { x: number; z: number } | null = null; private readonly speed = { x: 0, z: 0 };
  private tag: Sprite | null = null; private rig: CharacterRig | null = null; private readonly lean = new Quaternion();

  constructor(id: string, team: number, weapon: WeaponId, name: string | null) {
    this.team = TEAMS[team]!.color; const seed = hash(id); const paint = (i: number) => PAINT[(seed + i * 5) % PAINT.length]!;
    const mat = (color: number | Color, rough = 0.75, glow = 0) => { const m = new MeshStandardMaterial({ color, roughness: rough, emissive: color, emissiveIntensity: glow }); this.materials.push(m); return m; };
    const suit = mat(new Color(this.team).multiplyScalar(0.2).offsetHSL(0, -0.25, 0.03)); const vest = mat(this.team, 0.55, 0.12); const leather = mat(0x3a2a22, 0.8); const wood = mat(new Color(this.team).lerp(new Color(0xfff1d6), 0.25), 0.5, 0.08); const a = mat(paint(0), 0.5, 0.15); const b = mat(paint(1), 0.5, 0.15); const black = mat(0x120f16, 0.3);
    const put = (to: Object3D, g: BufferGeometry, m: MeshStandardMaterial, x: number, y: number, z: number) => { const o = new Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; to.add(o); return o; };
    this.root.add(this.body); this.body.add(this.torso);
    // Torso, measured from the hips.
    put(this.torso, new CapsuleGeometry(0.17, 0.26, 6, 14), suit, 0, 0.26, 0).scale.set(1.15, 1, 0.82); put(this.torso, new CapsuleGeometry(0.195, 0.14, 6, 14), vest, 0, 0.33, 0).scale.set(1.12, 1, 0.84); put(this.torso, new CylinderGeometry(0.19, 0.19, 0.07, 14), leather, 0, 0.09, 0).scale.z = 0.84;
    for (let i = 0; i < 3; i++) put(this.torso, new CylinderGeometry(0.028, 0.028, 0.09, 8), leather, -0.1 + i * 0.1, 0.18, -0.165); put(this.torso, new SphereGeometry(0.1, 10, 8), vest, -0.23, 0.47, 0).scale.y = 0.75; put(this.torso, new SphereGeometry(0.1, 10, 8), vest, 0.23, 0.47, 0).scale.y = 0.75;
    // The mask.
    this.head.position.set(0, 0.72, 0); this.torso.add(this.head); put(this.head, new CylinderGeometry(0.06, 0.07, 0.12, 8), suit, 0, -0.17, 0);
    put(this.head, new IcosahedronGeometry(0.175, 3), wood, 0, 0, 0).scale.set(0.95, 1.05, 1);
    const kind = seed % 4; const snout = put(this.head, new ConeGeometry(0.085, kind === 1 ? 0.11 : 0.19, 8), kind === 1 ? a : wood, 0, -0.045, kind === 1 ? -0.19 : -0.2); snout.rotation.x = -Math.PI / 2; if (kind !== 1) put(this.head, new SphereGeometry(0.026, 8, 8), black, 0, -0.04, -0.29);
    for (const s of [-1, 1]) {
      put(this.head, new SphereGeometry(kind === 1 ? 0.055 : 0.038, 10, 10), a, s * 0.075, 0.045, -0.13); put(this.head, new SphereGeometry(0.024, 8, 8), black, s * 0.078, 0.047, kind === 1 ? -0.175 : -0.158);
      if (kind === 0) { const e = put(this.head, new ConeGeometry(0.06, 0.18, 6), wood, s * 0.1, 0.2, 0.02); e.rotation.z = -s * 0.25; const i = put(this.head, new ConeGeometry(0.034, 0.12, 6), a, s * 0.1, 0.19, -0.022); i.rotation.z = -s * 0.25; }
      if (kind === 1) { const e = put(this.head, new ConeGeometry(0.035, 0.15, 5), b, s * 0.11, 0.18, 0); e.rotation.z = -s * 0.7; }
      if (kind === 2) { const h = put(this.head, new CylinderGeometry(0.012, 0.018, 0.22, 6), a, s * 0.1, 0.25, 0.02); h.rotation.z = -s * 0.45; const t = put(this.head, new CylinderGeometry(0.008, 0.012, 0.12, 6), b, s * 0.17, 0.27, 0); t.rotation.z = -s * 1.2; }
      if (kind === 3) { const e = put(this.head, new CapsuleGeometry(0.036, 0.2, 4, 8), wood, s * 0.075, 0.27, 0.03); e.rotation.z = -s * 0.15; e.scale.z = 0.5; }
      // Painted dots and rings.
      for (let k = 0; k < 4; k++) { const t = k * 0.42 - 0.2; put(this.head, new SphereGeometry(0.014, 6, 6), k % 2 ? a : b, s * 0.166 * Math.cos(t * 0.9), t * 0.16, -0.02 + k * 0.03); }
    }
    const ring = put(this.head, new TorusGeometry(0.155, 0.014, 6, 24), b, 0, 0.085, 0); ring.rotation.x = Math.PI / 2 - 0.15;
    fuse(this.head); fuse(this.torso);
    this.torso.add(this.hands);
    this.arms = [new Limb(this.torso, 0.6, 0.055, suit, leather), new Limb(this.torso, 0.6, 0.055, suit, leather)]; this.legs = [new Limb(this.body, 0.92, 0.082, suit, suit), new Limb(this.body, 0.92, 0.082, suit, suit)];
    const foot = (): Mesh => { const f = put(this.body, new CapsuleGeometry(0.055, 0.13, 4, 8), leather, 0, 0, 0); f.rotation.x = Math.PI / 2; return f; }; this.feet = [foot(), foot()];
    this.weapon = weapon; this.gun = buildGun(weapon, this.team); this.hands.add(this.gun.root);
    if (name !== null) { this.tag = nameTag(name, TEAMS[team]!.css); this.root.add(this.tag); }
  }
  /** Changes the mask and its body for a character already downloaded. The pose, the gun and where it can be hit stay the same. */
  wear(id: CharacterId): void {
    if (this.rig) return; this.rig = new CharacterRig(id, this.team);
    for (const o of [...this.torso.children, ...this.body.children]) if (o !== this.hands && o !== this.torso) { o.removeFromParent(); disposeGeometry(o); }
    this.materials.forEach((m) => m.dispose()); this.materials.splice(0, this.materials.length, ...this.rig.materials); this.body.add(this.rig.root);
  }
  hold(id: WeaponId): void { if (id === this.weapon) return; this.hands.remove(this.gun.root); disposeGeometry(this.gun.root); this.weapon = id; this.gun = buildGun(id, this.team); this.hands.add(this.gun.root); }
  hit(): void { this.flash = 1; }
  shot(): void { this.kick = 1; }
  muzzle(to: Vector3): Vector3 { return this.gun.root.localToWorld(to.set(...this.gun.muzzle)); }

  animate(p: Pose, alive: boolean, reloading: boolean, dt: number): void {
    const { root, body, torso } = this; root.position.set(p.x, p.y, p.z); root.rotation.y = p.yaw;
    const ease = (r: number) => 1 - Math.exp(-r * dt); if (dt > 0 && this.last) { const vx = (p.x - this.last.x) / dt; const vz = (p.z - this.last.z) / dt; const far = Math.hypot(vx, vz) > 20; this.speed.x += ((far ? 0 : vx) - this.speed.x) * ease(16); this.speed.z += ((far ? 0 : vz) - this.speed.z) * ease(16); } this.last = { x: p.x, z: p.z };
    // Travel seen from the body: x to its right, z backwards.
    const cos = Math.cos(p.yaw); const sin = Math.sin(p.yaw); const mx = this.speed.x * cos - this.speed.z * sin; const mz = this.speed.x * sin + this.speed.z * cos; const speed = Math.hypot(mx, mz); const move = p.grounded && !p.slide ? Math.min(1, speed / 2.5) : 0;
    this.cycle += dt * (4.5 + speed * 1.15) * (move > 0.05 ? 1 : 0); this.low += ((p.crouch ? 1 : 0) - this.low) * ease(16); this.fall += ((alive ? 0 : 1) - this.fall) * ease(alive ? 60 : 7); this.kick *= Math.exp(-14 * dt); this.flash *= Math.exp(-11 * dt);
    for (const m of this.materials) m.emissiveIntensity = (m.userData.glow ??= m.emissiveIntensity) as number + this.flash * 0.9;
    const hips = MathUtils.lerp(0.87, 0.36, this.low) + Math.abs(Math.sin(this.cycle)) * 0.035 * move; const lean = MathUtils.clamp(-mz * 0.018, -0.1, 0.16) * move;
    torso.position.set(0, hips, 0.05 * this.low); torso.rotation.set(-lean - 0.12 * this.low + (p.slide ? 0.45 : 0), 0, 0); this.head.rotation.x = MathUtils.clamp(p.pitch, -0.7, 0.7) + lean;
    // The mask stays where the rules put the head, whatever the pose.
    this.head.position.y = Math.max(0.55, (MathUtils.lerp(BODY.stand, BODY.crouch, this.low) - BODY.headRadius - hips) / Math.max(0.8, Math.cos(torso.rotation.x)));
    const melee = this.weapon === 'obsidiana'; const small = this.weapon === 'colibri' || this.weapon === 'pinata' || melee;
    this.hands.position.set(small ? 0.06 : 0.1, 0.42 + p.pitch * 0.12, small ? -0.42 : -0.24); this.hands.rotation.set(p.pitch * 0.95 + lean + this.kick * (melee ? -1.1 : 0.1) - (reloading ? 0.45 : 0), reloading ? 0.35 : 0, 0); this.hands.position.z += this.kick * (melee ? -0.15 : 0.05);
    this.hands.updateMatrix(); const [r, l] = this.arms; const grip = new Vector3(0, -0.05, 0.02).applyMatrix4(this.hands.matrix); const other = reloading ? new Vector3(-0.05, -0.12, -0.05) : new Vector3(...this.gun.support); other.applyMatrix4(this.hands.matrix); if (melee) other.set(-0.3, 0.12, -0.12);
    const feet: Vector3[] = [];
    if (!this.rig) { r.set(new Vector3(0.24, 0.46, 0), grip, new Vector3(0.6, -1, 0.3)); l.set(new Vector3(-0.24, 0.46, 0), other, new Vector3(-0.6, -1, 0.2)); }
    const dx = speed > 0.1 ? mx / speed : 0; const dz = speed > 0.1 ? mz / speed : 0; const stride = Math.min(0.42, 0.14 + speed * 0.04) * move;
    this.legs.forEach((leg, i) => {
      const s = i ? 1 : -1; const at = this.cycle + (i ? Math.PI : 0); const swing = Math.cos(at) * stride; const lift = Math.max(0, -Math.sin(at)) * 0.2 * move + 0.05; const foot = new Vector3(s * 0.12 + dx * swing, lift, dz * swing + this.low * (1 - move) * (i ? 0.22 : -0.24));
      if (!p.grounded) foot.set(s * 0.13, 0.22 + (i ? 0.14 : 0), i ? 0.12 : -0.16); if (p.slide) foot.set(s * 0.13, 0.1, i ? -0.72 : -0.45);
      feet.push(foot); if (this.rig) return;
      leg.set(new Vector3(s * 0.1, hips, 0.03 * this.low), foot, new Vector3(s * 0.12, 0.1, -1)); this.feet[i]!.position.copy(foot).add(v1.set(0, 0.01, -0.05));
    });
    if (this.rig) {
      torso.updateMatrix(); this.lean.setFromEuler(torso.rotation);
      this.rig.pose({ headY: MathUtils.lerp(BODY.stand, BODY.crouch, this.low) - BODY.headRadius, lean: this.lean, nod: MathUtils.clamp(p.pitch, -0.7, 0.7), grip: grip.applyMatrix4(torso.matrix), support: other.applyMatrix4(torso.matrix), feet: [feet[0]!, feet[1]!], flat: p.grounded && !p.slide });
    }
    // Falls backwards and sinks a little, out of the way of those still playing.
    body.rotation.x = this.fall * 1.5; body.position.y = this.fall * 0.14; if (this.tag) { this.tag.visible = alive; this.tag.position.y = MathUtils.lerp(2.2, 1.6, this.low); }
  }
  dispose(): void { if (this.rig) { this.rig.root.removeFromParent(); this.rig.dispose(); } /* its geometry is shared by everyone who wears it */ disposeGeometry(this.root); this.materials.forEach((m) => m.dispose()); if (this.tag) { this.tag.material.map?.dispose(); this.tag.material.dispose(); } }
}
/** Joins the pieces that never move apart, one mesh per material: a fighter goes from some sixty draw calls to twenty. */
function fuse(group: Group): void {
  const by = new Map<MeshStandardMaterial, BufferGeometry[]>();
  for (const o of [...group.children]) {
    if (!(o instanceof Mesh)) continue; o.updateMatrix(); const plain = (o.geometry as BufferGeometry).index ? (o.geometry as BufferGeometry).toNonIndexed() : (o.geometry as BufferGeometry).clone(); plain.applyMatrix4(o.matrix);
    const m = o.material as MeshStandardMaterial; by.set(m, [...(by.get(m) ?? []), plain]); group.remove(o); o.geometry.dispose();
  }
  for (const [m, list] of by) { const mesh = new Mesh(mergeGeometries(list), m); mesh.castShadow = true; group.add(mesh); list.forEach((g) => g.dispose()); }
}
function disposeGeometry(o: Object3D): void { o.traverse((m) => { if (m instanceof Mesh) m.geometry.dispose(); }); }

function nameTag(name: string, color: string): Sprite {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d')!; g.font = '700 30px system-ui, sans-serif'; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = 'rgba(15,10,22,.85)'; g.fillStyle = color; g.strokeText(name, 128, 34); g.fillText(name, 128, 34); g.beginPath(); g.moveTo(120, 48); g.lineTo(136, 48); g.lineTo(128, 60); g.fill();
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; const s = new Sprite(new SpriteMaterial({ map: t, depthTest: false, transparent: true, sizeAttenuation: true, fog: false })); s.scale.set(1.5, 0.375, 1); s.renderOrder = 5; return s;
}
