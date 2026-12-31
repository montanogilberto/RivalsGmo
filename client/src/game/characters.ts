import { Bone, type BufferAttribute, DoubleSide, Group, Matrix4, MeshStandardMaterial, type Object3D, Quaternion, SkinnedMesh, Sphere, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { BODY, type CharacterId } from '@asalto/shared';
import chaman from '../assets/characters/chaman.glb?url';
import gael from '../assets/characters/gael.glb?url';
import gilbertito from '../assets/characters/gilbertito.glb?url';
import robot from '../assets/characters/robot.glb?url';
import trol from '../assets/characters/trol.glb?url';

const FILES: Readonly<Record<CharacterId, string>> = { gael, gilbertito, trol, chaman, robot };
const BONES = ['Hips', 'Spine', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'] as const;
/** From the neck joint to the middle of the head, up and forwards, in each model's own size. */
const HEAD: Readonly<Record<CharacterId, readonly [up: number, front: number]>> = { gael: [0.13, 0.05], gilbertito: [0.13, 0.05], trol: [0.19, 0.11], chaman: [0.1, -0.03], robot: [0.09, 0] };
/** Where the head is while standing: every character is scaled until its own is there. */
const HEAD_AT = BODY.stand - BODY.headRadius;

const ready = new Map<CharacterId, Group>(); const asked = new Map<CharacterId, Promise<boolean>>();
/** False when it can't be had: the fighter then keeps the mask, and the match goes on. A failed download is tried again the next time. */
export function loadCharacter(id: CharacterId): Promise<boolean> {
  let job = asked.get(id);
  if (!job) {
    job = new GLTFLoader().loadAsync(FILES[id]).then(({ scene }) => { ready.set(id, prepare(scene, id)); return true; }).catch((e: unknown) => { console.warn('[character]', id, e); asked.delete(id); return false; });
    asked.set(id, job);
  }
  return job;
}
export const hasCharacter = (id: CharacterId): boolean => ready.has(id);

/** Leaves the model looking at -Z, with the size of the rules and every bone unrotated, so that poses can work with plain offsets. */
function prepare(scene: Group, id: CharacterId): Group {
  const missing = BONES.filter((b) => !scene.getObjectByName(b)); if (missing.length) throw new Error(`no ${missing.join(', ')}`);
  scene.updateMatrixWorld(true); const skins: SkinnedMesh[] = []; const joints = new Map<Object3D, Vector3>();
  scene.traverse((o) => { if (o instanceof Bone) joints.set(o, o.getWorldPosition(new Vector3())); else if (o instanceof SkinnedMesh) skins.push(o); });
  const scale = HEAD_AT / (scene.getObjectByName('Head')!.getWorldPosition(new Vector3()).y + HEAD[id][0]);
  const turn = new Matrix4().makeRotationY(Math.PI / 2).scale(new Vector3(scale, scale, scale)); for (const at of joints.values()) at.applyMatrix4(turn);
  const out = new Group(); out.userData.face = new Vector3(0, HEAD[id][0], -HEAD[id][1]).multiplyScalar(scale); const hips = scene.getObjectByName('Hips')!; out.add(hips);
  for (const [bone, at] of joints) { bone.quaternion.identity(); bone.scale.setScalar(1); bone.position.copy(at).sub(joints.get(bone.parent!) ?? new Vector3()); }
  out.updateMatrixWorld(true);
  for (const skin of skins) {
    skin.geometry.applyMatrix4(turn); separate(skin); skin.position.set(0, 0, 0); skin.quaternion.identity(); skin.scale.setScalar(1); out.add(skin); skin.updateMatrixWorld(true);
    skin.skeleton.calculateInverses(); skin.bindMatrix.identity(); skin.bindMatrixInverse.identity(); skin.normalizeSkinWeights();
  }
  return out;
}

/** The bodies were modelled with the arms down, so some sleeves are one piece with the waist: gives each vertex to one or the other and removes what joins them. */
function separate({ geometry, skeleton }: SkinnedMesh): void {
  const { skinIndex, skinWeight } = geometry.attributes as { skinIndex?: BufferAttribute; skinWeight?: BufferAttribute }; const { index } = geometry; if (!index || !skinIndex || !skinWeight) return;
  const part = skeleton.bones.map((b) => (/ForeArm|Hand/.test(b.name) ? 1 : /Hips|Spine|Leg|Foot/.test(b.name) ? 2 : 0)); const of = new Uint8Array(skinIndex.count);
  for (let v = 0; v < of.length; v++) {
    const sum = [0, 0, 0]; for (let i = 0; i < 4; i++) { const k = part[skinIndex.getComponent(v, i)] ?? 0; sum[k]! += skinWeight.getComponent(v, i); }
    const arm = sum[1]!; const body = sum[2]!; of[v] = Math.max(arm, body) < 0.35 ? 0 : arm > body ? 1 : 2; if (arm < 0.02 || body < 0.02) continue;
    const gone = arm > body ? 2 : 1; for (let i = 0; i < 4; i++) if (part[skinIndex.getComponent(v, i)] === gone) skinWeight.setComponent(v, i, 0);
  }
  const kept: number[] = []; for (let i = 0; i < index.count; i += 3) { const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]; const p = t.map((v) => of[v]); if (!(p.includes(1) && p.includes(2))) kept.push(...t); }
  geometry.setIndex(kept);
}

const a = new Vector3(); const b = new Vector3(); const c = new Vector3(); const q = new Quaternion(); const q2 = new Quaternion();
type Chain = [upper: Object3D, lower: Object3D, end: Object3D];
/** Bends a two-bone limb until its end reaches `to`, given in the space of its parent. The joint goes towards `hint`. */
function reach([upper, lower, end]: Chain, to: Vector3, hint: Vector3): void {
  const l1 = lower.position.length(); const l2 = end.position.length(); const line = a.copy(to).sub(upper.position); const d = Math.max(Math.abs(l1 - l2) + 0.02, Math.min(line.length(), (l1 + l2) * 0.995)); line.normalize();
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d); const out = b.copy(hint).addScaledVector(line, -hint.dot(line)).normalize();
  const joint = c.copy(line).multiplyScalar(along).addScaledVector(out, Math.sqrt(Math.max(0, l1 * l1 - along * along))); const tip = line.multiplyScalar(d).sub(joint).normalize();
  upper.quaternion.setFromUnitVectors(b.copy(lower.position).normalize(), joint.normalize()); q.setFromUnitVectors(b.copy(end.position).normalize(), tip); lower.quaternion.copy(upper.quaternion).invert().multiply(q);
}

/** What the match wants of a body, in its own space: feet at y = 0, looking at -Z. */
export interface Stance { headY: number; lean: Quaternion; nod: number; grip: Vector3; support: Vector3; feet: readonly [left: Vector3, right: Vector3]; flat: boolean }
const ELBOWS = [new Vector3(0.6, -1, 0.3), new Vector3(-0.6, -1, 0.2)] as const;

export class CharacterRig {
  readonly root: Object3D; readonly materials: MeshStandardMaterial[] = [];
  private readonly hips: Object3D; private readonly spine: Object3D; private readonly head: Object3D; private readonly arms: [Chain, Chain]; private readonly legs: [Chain, Chain];
  private readonly face: Vector3; private readonly ankle: number; private readonly wide: number; private readonly to = new Vector3();
  constructor(id: CharacterId, team: number) {
    this.root = clone(ready.get(id)!);
    this.root.traverse((o) => {
      if (!(o instanceof SkinnedMesh)) return; const { name, map } = o.material as MeshStandardMaterial; const vest = name === 'Team';
      // What has a texture is shaded smoothly; what is painted by vertex, flat.
      const m = new MeshStandardMaterial({ color: vest ? team : 0xffffff, map, vertexColors: !map && o.geometry.hasAttribute('color'), flatShading: !o.geometry.hasAttribute('normal'), roughness: 0.75, side: DoubleSide, emissive: vest ? team : 0xffffff, emissiveIntensity: vest ? 0.14 : 0 });
      this.materials.push(m); o.material = m; o.castShadow = true; o.boundingSphere = new Sphere(new Vector3(0, 0.9, 0), 1.9);
    });
    const bone = (n: (typeof BONES)[number]) => this.root.getObjectByName(n)!; this.hips = bone('Hips'); this.spine = bone('Spine'); this.head = bone('Head');
    this.arms = [[bone('RightArm'), bone('RightForeArm'), bone('RightHand')], [bone('LeftArm'), bone('LeftForeArm'), bone('LeftHand')]]; this.legs = [[bone('LeftUpLeg'), bone('LeftLeg'), bone('LeftFoot')], [bone('RightUpLeg'), bone('RightLeg'), bone('RightFoot')]];
    this.face = ready.get(id)!.userData.face as Vector3; const [x, y, z] = this.legs[1]; this.ankle = this.hips.position.y + x.position.y + y.position.y + z.position.y; this.wide = Math.min(0.2, x.position.x + y.position.x + z.position.x) - 0.12;
  }
  pose(s: Stance): void {
    const { hips, spine, head, to } = this;
    // The middle of the head goes where shots look for it, whatever the pose, and the rest hangs from there.
    q2.setFromAxisAngle(a.set(1, 0, 0), s.nod); hips.position.set(0, s.headY, 0).sub(to.copy(this.face).applyQuaternion(q2)).sub(to.copy(head.position).applyQuaternion(s.lean)).sub(spine.position);
    spine.quaternion.copy(s.lean); head.quaternion.copy(s.lean).invert().multiply(q2);
    q2.copy(s.lean).invert();
    for (const [i, hand] of [s.grip, s.support].entries()) { to.copy(hand).sub(hips.position).sub(spine.position).applyQuaternion(q2); const arm = this.arms[i]!; to.addScaledVector(a.copy(to).sub(arm[0].position).normalize(), -0.07); reach(arm, to, ELBOWS[i]!); }
    for (const [i, foot] of s.feet.entries()) {
      const leg = this.legs[i]!; const side = i ? 1 : -1; to.copy(foot).sub(hips.position); to.x += side * this.wide; to.y += this.ankle - 0.05; reach(leg, to, KNEES[i]!);
      if (s.flat) leg[2].quaternion.copy(leg[0].quaternion).multiply(leg[1].quaternion).invert(); else leg[2].quaternion.identity();
    }
  }
  dispose(): void { this.root.traverse((o) => { if (o instanceof SkinnedMesh) o.skeleton.dispose(); }); }
}
const KNEES = [new Vector3(-0.15, 0.1, -1), new Vector3(0.15, 0.1, -1)] as const;
