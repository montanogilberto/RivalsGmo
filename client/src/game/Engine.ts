import { ACESFilmicToneMapping, DirectionalLight, Group, HemisphereLight, MathUtils, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer, Mesh, CapsuleGeometry, MeshStandardMaterial, type Object3D } from 'three';
import {
  LAG, MAPS, TEAMS, TICK_RATE, decodeInput, encodeInput, eyeOf, eyes, isCharacter, isMapId, pelletsOf, rayWorld, spreadOf, weaponIn,
  type ArenaMap, type DuelState, type Fighter, type Fx, type PlayerInput, type WeaponId,
} from '@asalto/shared';
import { session } from '../net/Session';
import { settings, type Quality } from '../utils/settings';
import { Store } from '../utils/store';
import { AdaptiveResolution } from './AdaptiveResolution';
import { Arena } from './Arena';
import { audio, type Place } from './Audio';
import { Effects } from './Effects';
import { hasCharacter, loadCharacter } from './characters';
import { FighterModel } from './FighterModel';
import { buildGun, buildPinata, type Gun } from './guns';
import { Input } from './Input';
import { ServerClock, Track } from './interpolation';
import { Kits } from './kits';
import { Predictor } from './Predictor';
import { isSolid } from './Volume';

const QUALITY: Readonly<Record<Quality, { textures: number; shadows: number; pixels: number }>> = { baja: { textures: 256, shadows: 0, pixels: 1 }, media: { textures: 256, shadows: 1024, pixels: 1.25 }, alta: { textures: 512, shadows: 2048, pixels: 1.5 } };
const TICK_MS = 1000 / TICK_RATE;
/** The light in the air stops at people too. Not at their names. */
const solid = (root: Object3D) => root.traverse((o) => { if (o instanceof Mesh) isSolid(o); });

export interface Gauge { weapon: WeaponId; slot: number; ammo: number; spare: number; throws: number; primary: string; secondary: string; reloading: boolean; scope: boolean; aiming: boolean; watching: string | null }
export interface Line { key: number; by: string; byTeam: number; on: string; onTeam: number; w: string; head: boolean; mine: boolean }
export interface Pulse { key: number; angle: number }
/** Health the player just got back. */
export interface Healed { key: number; amount: number }

/** Draws the match and turns the player's hands into inputs. Decides nothing: the server does. */
export class Engine {
  readonly input: Input;
  readonly gauge = new Store<Gauge | null>(null); readonly feed = new Store<Line[]>([]); readonly hurt = new Store<Pulse[]>([]); readonly marker = new Store<{ key: number; kind: 'hit' | 'head' | 'kill' } | null>(null); readonly healed = new Store<Healed | null>(null); readonly fps = new Store(0);
  /** Set by the interface: the crosshair opens every frame, too often for React. */
  crosshair: HTMLElement | null = null;
  private readonly renderer: WebGLRenderer; private readonly camera = new PerspectiveCamera(80, 1, 0.05, 700); private arena!: Arena; private effects!: Effects; private kits!: Kits; private map!: ArenaMap;
  private readonly hand = new Scene(); private readonly handCamera = new PerspectiveCamera(55, 1, 0.01, 10); private readonly holder = new Group(); private gun: Gun | null = null; private held = '';
  private readonly predictor = new Predictor(); private readonly clock = new ServerClock(); private readonly tracks = new Map<string, Track>(); private readonly models = new Map<string, { model: FighterModel; team: number; name: string; character: string; stride: number }>(); private readonly pinatas = new Map<string, Object3D>();
  private readonly adaptive = new AdaptiveResolution(); private frame = 0; private last = 0; private pending = 0; private phase = ''; private round = -1; private seconds = -1; private key = 0; private disposed = false; private frames = 0; private since = 0;
  private sights = 0; private kick = 0; private climb = 0; private eye = 1.62; private draw = 1; private sway = { x: 0, y: 0 }; private lastLook = { yaw: 0, pitch: 0 }; private walk = 0; private swing = 0; private shake = 0; private dying: { by: string } | null = null; private readonly resize: ResizeObserver; private arms: Group | null = null;

  static async create(canvas: HTMLCanvasElement, map: string): Promise<Engine> { const m = MAPS[isMapId(map) ? map : 'astillero']; const worn = [...new Set([...(session.state?.fighters.values() ?? [])].map((f) => (f as Fighter).character))].filter(isCharacter); await Promise.all([Arena.load(m, QUALITY[settings.get().quality]), ...worn.map(loadCharacter)]); return new Engine(canvas, m); }
  private constructor(canvas: HTMLCanvasElement, map: ArenaMap) {
    const q = QUALITY[settings.get().quality]; this.map = map; this.input = new Input(canvas);
    const r = this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); r.toneMapping = ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = q.shadows > 0; r.shadowMap.type = PCFShadowMap; r.autoClear = false;
    this.arena = new Arena(r, map, q); this.effects = new Effects(this.arena.scene, map.blocks); this.kits = new Kits(this.arena.scene, map); this.predictor.boxes = map.blocks; this.camera.rotation.order = 'YXZ';
    this.hand.environment = this.arena.environment.texture; this.hand.environmentIntensity = 0.8; const sun = new DirectionalLight(this.arena.sun.color, 2.6); sun.position.set(0.6, 1.5, 0.8); this.hand.add(sun, new HemisphereLight(0xffffff, 0x8a7a6a, 0.9), this.holder);
    const fit = () => { const w = canvas.clientWidth || 1; const h = canvas.clientHeight || 1; r.setPixelRatio(Math.min(window.devicePixelRatio, q.pixels) * this.adaptive.scale); r.setSize(w, h, false); this.camera.aspect = this.handCamera.aspect = w / h; this.handCamera.updateProjectionMatrix(); }; this.fit = fit; this.resize = new ResizeObserver(fit); this.resize.observe(canvas); fit();
    r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true; r.compile(this.arena.scene, this.camera); session.onState = (s) => this.onState(s); session.onFx = (fx) => { for (const f of fx) this.onFx(f); }; if (session.state) this.onState(session.state); this.last = performance.now(); this.frame = requestAnimationFrame(this.loop);
  }
  private readonly fit: () => void;
  private get me(): Fighter | undefined { return session.state?.fighters.get(session.id) as Fighter | undefined; }
  private get moving(): boolean { return this.phase === 'active' || this.phase === 'roundEnd'; }

  private onState(s: DuelState): void {
    if (this.disposed) return; this.clock.observe(s.tick, performance.now()); const me = s.fighters.get(session.id) as Fighter | undefined;
    if (s.phase !== this.phase) { const before = this.phase; this.phase = s.phase; if (s.phase === 'roundEnd' && before) audio.round(s.winner < 0 || !me ? null : s.winner === me.team); if (s.phase === 'results' && before) audio.round(me ? s.winner === me.team : null); if (s.phase === 'active') audio.tick(true); this.seconds = -1; }
    if (s.phase === 'countdown') { const left = Math.ceil((s.until - s.tick) / TICK_RATE); if (left !== this.seconds) { this.seconds = left; audio.tick(false); } }
    if (me && (s.round !== this.round || (s.phase === 'loadout' && this.round !== 0))) { this.round = s.round; this.input.yaw = me.yaw; this.input.pitch = 0; this.input.stand(); this.lastLook = { yaw: me.yaw, pitch: 0 }; this.effects.clear(); this.dying = null; }
    if (me) this.predictor.reconcile(me, me.seq, this.moving && me.alive);
    for (const [id, f] of s.fighters.entries() as IterableIterator<[string, Fighter]>) {
      if (id === session.id) continue; let t = this.tracks.get(id); if (!t) this.tracks.set(id, t = new Track()); t.push(s.tick, { x: f.x, y: f.y, z: f.z, yaw: f.yaw, pitch: f.pitch, crouch: f.crouch, grounded: f.grounded, slide: f.slide > 0 });
      const old = this.models.get(id); const name = me && f.team === me.team ? f.name : ''; if (old && (old.team !== f.team || old.name !== name || old.character !== f.character)) { this.arena.scene.remove(old.model.root); old.model.dispose(); this.models.delete(id); }
      if (!this.models.has(id)) { const model = new FighterModel(id, f.team, weaponIn(f, f.slot).id as WeaponId, name || null); this.arena.scene.add(model.root); solid(model.root); this.models.set(id, { model, team: f.team, name, character: f.character, stride: 0 }); this.dress(id, model, f.character); }
    }
    for (const [id, m] of this.models) if (!s.fighters.has(id)) { this.arena.scene.remove(m.model.root); m.model.dispose(); this.models.delete(id); this.tracks.delete(id); }
    for (const [id, p] of s.pinatas.entries() as IterableIterator<[string, { x: number; y: number; z: number }]>) { let o = this.pinatas.get(id); if (!o) { o = buildPinata(); o.scale.setScalar(1.5); this.arena.scene.add(o); this.pinatas.set(id, o); o.position.set(p.x, p.y, p.z); } o.userData.to = new Vector3(p.x, p.y, p.z); }
    for (const [id, o] of this.pinatas) if (!s.pinatas.has(id)) { this.arena.scene.remove(o); this.pinatas.delete(id); }
  }
  /** The mask is there from the start; the character replaces it as soon as it has been downloaded. */
  private dress(id: string, model: FighterModel, character: string): void {
    if (!isCharacter(character)) return; if (hasCharacter(character)) { model.wear(character); solid(model.root); return; }
    void loadCharacter(character).then((ok) => { if (ok && !this.disposed && this.models.get(id)?.model === model) { model.wear(character); solid(model.root); } });
  }
  private place(p: { x: number; y: number; z: number }): Place { const v = new Vector3(p.x, p.y, p.z).sub(this.camera.position); const distance = v.length(); v.applyQuaternion(this.camera.quaternion.clone().invert()); return { distance, pan: distance < 0.5 ? 0 : MathUtils.clamp(v.x / distance, -1, 1) }; }
  private name(id: string): { name: string; team: number } { const f = session.state?.fighters.get(id); return { name: f?.name ?? '?', team: f?.team ?? 0 }; }

  private onFx(f: Fx): void {
    if (f.e === 'shot') {
      if (f.by === session.id) { for (let i = 0; i < f.to.length; i += 4) if (f.to[i + 3]) this.effects.confetti(new Vector3(f.to[i], f.to[i + 1], f.to[i + 2]), 4, 2); return; } // the rest was drawn at once, when the trigger was pulled
      const m = this.models.get(f.by); if (!m) return; const from = m.model.muzzle(new Vector3()); m.model.shot(); audio.shot(f.w as WeaponId, this.place(from)); if (f.to.length) this.effects.flash(from);
      for (let i = 0; i < f.to.length; i += 4) { const to = new Vector3(f.to[i], f.to[i + 1], f.to[i + 2]); this.effects.tracer(from, to); if (f.to[i + 3]) this.effects.confetti(to, 4, 2); else if (!this.outside(to)) this.effects.impact(to); }
    } else if (f.e === 'hit') {
      this.models.get(f.on)?.model.hit(); if (f.by === session.id && f.on !== session.id) { audio.hit(f.head); this.marker.set({ key: ++this.key, kind: f.head ? 'head' : 'hit' }); }
      if (f.on === session.id) { audio.hurt(); this.shake = Math.min(1, this.shake + f.amount / 60); const angle = Math.atan2(f.from[0] - this.camera.position.x, -(f.from[2] - this.camera.position.z)) + this.input.yaw; const key = ++this.key; this.hurt.set([...this.hurt.get().slice(-3), { key, angle }]); setTimeout(() => this.hurt.set(this.hurt.get().filter((h) => h.key !== key)), 900); }
    } else if (f.e === 'kill') {
      const [a, b] = [this.name(f.by), this.name(f.on)]; const key = ++this.key; const mine = f.by === session.id || f.on === session.id; this.feed.set([...this.feed.get().slice(-4), { key, by: a.name, byTeam: a.team, on: b.name, onTeam: b.team, w: f.w, head: f.head, mine }]); setTimeout(() => this.feed.set(this.feed.get().filter((l) => l.key !== key)), 6000);
      if (f.by === session.id && f.on !== session.id) { audio.kill(); this.marker.set({ key: ++this.key, kind: 'kill' }); } if (f.on === session.id) this.dying = { by: f.by }; const m = this.models.get(f.on); if (m) this.effects.confetti(m.model.root.position.clone().add(new Vector3(0, 1.1, 0)), 60, 4.5);
    } else if (f.e === 'boom') { const at = new Vector3(...f.at); this.effects.boom(at); const p = this.place(at); audio.boom(p); this.shake = Math.min(1, this.shake + Math.max(0, 1 - p.distance / 14)); }
    else if (f.e === 'heal') {
      const k = this.map.kits[f.kit]; if (!k) return; const at = new Vector3(k.x, 0.8, k.z); this.effects.heal(at);
      if (f.by !== session.id) { audio.heal(this.place(at)); return; }
      audio.heal(); const key = ++this.key; this.healed.set({ key, amount: f.amount }); setTimeout(() => { if (this.healed.get()?.key === key) this.healed.set(null); }, 1200);
    } else if (f.e === 'reload' && f.by !== session.id) { const m = this.models.get(f.by); if (m) audio.reload(this.place(m.model.root.position)); }
  }

  private tick(now: number): void {
    const me = this.me; const { now: body } = this.predictor; if (!me) return; const alive = me.alive; const seen = this.clock.tickAt(now) - LAG.interpolationTicks;
    // Encoded and decoded on purpose: prediction must use the very numbers the server will receive.
    const input = decodeInput(encodeInput({ ...this.input.read(body.slot), seq: this.predictor.nextSeq(), seen: Math.max(0, seen) })) as PlayerInput; if (this.phase === 'waiting' || this.phase === 'results') return;
    session.input(input); if (!alive) return; const slot = body.slot; const act = this.predictor.apply(input, this.moving); if (body.slot !== slot) this.draw = 0;
    if (act?.kind === 'shot') {
      const w = act.weapon; audio.shot(w.id as WeaponId); this.kick = 1; if (w.slot === 2) { this.swing = 1; return; } this.input.pitch = Math.min(1.5, this.input.pitch + w.kick * (body.aiming ? 0.75 : 1)); this.climb += w.kick * 0.55; this.input.yaw += (Math.random() - 0.5) * 2 * w.sway;
      const from = eyes(body); const muzzle = this.muzzle(); this.effects.flash(muzzle); for (const d of pelletsOf(body, w, act.seed)) { const n = rayWorld(from, d, this.map.blocks, w.range); const to = new Vector3(from.x + d.x * n, from.y + d.y * n, from.z + d.z * n); this.effects.tracer(muzzle, to); if (n < w.range - 0.01 && !this.outside(to) && !this.covers(from, d, n)) this.effects.impact(to); }
    } else if (act?.kind === 'reload') audio.reload(); else if (act?.kind === 'empty') audio.empty(); else if (act?.kind === 'throw') { this.swing = 1; this.draw = 0; }
  }
  /** Somebody seems to be in the way: then the wall behind gets no mark. The server says whether it was a hit. */
  private covers(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, n: number): boolean { const s = session.state; if (!s) return false; for (const [id, m] of this.models) { if (!s.fighters.get(id)?.alive || m.name) continue; const p = m.model.root.position; const t = (p.x - o.x) * d.x + (p.y + 0.9 - o.y) * d.y + (p.z - o.z) * d.z; if (t > 0 && t < n && Math.hypot(o.x + d.x * t - p.x, o.z + d.z * t - p.z) < 0.35 && Math.abs(o.y + d.y * t - p.y - 0.9) < 0.95) return true; } return false; }
  /** Stopped by the invisible part of a fence: no mark hangs in the air. */
  private outside(p: Vector3): boolean { return this.map.blocks.some((b) => b.hidden && p.y > b.y && Math.abs(p.x - b.x) < b.w / 2 + 0.05 && Math.abs(p.z - b.z) < b.d / 2 + 0.05); }
  private muzzle(): Vector3 { const p = new Vector3(0.12 * (1 - this.sights), -0.1 + 0.03 * this.sights, -0.8); return p.applyQuaternion(this.camera.quaternion).add(this.camera.position); }

  private readonly loop = (now: number): void => {
    if (this.disposed) return; this.frame = requestAnimationFrame(this.loop); const ms = now - this.last; this.last = now; const dt = Math.min(0.1, ms / 1000); if (this.adaptive.frame(ms) !== null) this.fit();
    this.frames++; if (now - this.since > 1000) { this.fps.set(Math.round((this.frames * 1000) / (now - this.since))); this.frames = 0; this.since = now; }
    this.pending = Math.min(this.pending + ms, TICK_MS * 5); while (this.pending >= TICK_MS) { this.pending -= TICK_MS; this.tick(now); } this.draw3d(now, dt);
  };

  private draw3d(now: number, dt: number): void {
    const s = session.state; const me = this.me; const { camera, predictor: { now: body } } = this; if (!s) return; const ease = (r: number) => 1 - Math.exp(-r * dt); const at = this.clock.tickAt(now) - LAG.interpolationTicks;
    for (const [id, m] of this.models) {
      const f = s.fighters.get(id) as Fighter | undefined; const p = this.tracks.get(id)?.sample(at); if (!f || !p) continue; m.model.hold(weaponIn(f, f.slot).id as WeaponId); const before = m.model.root.position.clone(); m.model.animate(p, f.alive, f.reload > 0, dt);
      if (f.alive && p.grounded && !p.crouch) { m.stride += Math.hypot(p.x - before.x, p.z - before.z); if (m.stride > 2.3) { m.stride = 0; audio.step(this.place(p)); } }
    }
    for (const o of this.pinatas.values()) { o.position.lerp(o.userData.to as Vector3, ease(30)); o.rotation.x += dt * 9; o.rotation.z += dt * 6; }

    const alive = me?.alive ?? false; const w = weaponIn(body, body.slot); this.sights += ((body.aiming && alive ? 1 : 0) - this.sights) * ease(16); this.kick *= Math.exp(-13 * dt); this.swing *= Math.exp(-7 * dt); this.draw += (1 - this.draw) * ease(9); this.shake *= Math.exp(-6 * dt);
    // Part of the climb of the muzzle comes back on its own.
    const back = this.climb * ease(7); this.climb -= back; this.input.pitch -= back; const zoom = 1 + (w.zoom - 1) * this.sights; this.input.zoom = zoom; const scope = w.id === 'tecolote' && this.sights > 0.85; let watching: string | null = null;
    if (alive) {
      this.input.glide(dt); const p = this.predictor.sample(this.pending / TICK_MS, dt); this.eye += (eyeOf(body) - this.eye) * ease(18); camera.position.set(p.x, p.y + this.eye, p.z); const j = this.shake * 0.02; camera.rotation.set(this.input.pitch + (Math.random() - 0.5) * j, this.input.yaw + (Math.random() - 0.5) * j, body.slide > 0 ? 0.045 : 0);
    } else if (me) {
      // Out of the round: over the shoulder of a teammate, or of whoever did it.
      const mate = [...this.models].find(([id, m]) => m.team === me.team && s.fighters.get(id)?.alive) ?? [...this.models].find(([id]) => id === this.dying?.by) ?? [...this.models].find(([id]) => s.fighters.get(id)?.alive); const pose = mate && this.tracks.get(mate[0])?.sample(at);
      if (mate && pose) { watching = this.name(mate[0]).name; const eye = { x: pose.x, y: pose.y + 1.75, z: pose.z }; const d = { x: Math.sin(pose.yaw), y: 0.12, z: Math.cos(pose.yaw) }; const n = Math.hypot(d.x, d.y, d.z); const v = { x: d.x / n, y: d.y / n, z: d.z / n }; const far = Math.max(0.3, rayWorld(eye, v, this.map.blocks, 2.9) - 0.2); camera.position.lerp(new Vector3(eye.x + v.x * far, eye.y + v.y * far, eye.z + v.z * far), ease(9)); camera.rotation.set(-0.08 + pose.pitch * 0.5, camera.rotation.y + MathUtils.euclideanModulo(pose.yaw - camera.rotation.y + Math.PI, Math.PI * 2) * ease(9) - Math.PI * ease(9), 0); }
    }
    const fov = settings.get().fov; const wide = alive && Math.hypot(body.vx, body.vz) > 6.4 ? 5 : 0; const want = MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(fov) / 2) / zoom)) + wide; camera.fov += (want - camera.fov) * ease(18); camera.updateProjectionMatrix();
    this.arena.update(now / 1000, camera.position); this.effects.update(dt); this.kits.update(now / 1000, s.kits); this.viewmodel(body, dt, alive && !scope);
    // Shadows move at half the pace of the picture: nobody notices, and they cost a fifth of the frame.
    this.shade = !this.shade; if (this.shade) this.renderer.shadowMap.needsUpdate = true; this.arena.prepare(this.renderer, camera); this.renderer.clear(); this.arena.render(this.renderer, camera); if (alive && !scope) { this.renderer.clearDepth(); this.renderer.render(this.hand, this.handCamera); }

    if (this.crosshair) { const px = (Math.tan(spreadOf(body, w)) / Math.tan(MathUtils.degToRad(camera.fov) / 2)) * (this.renderer.domElement.clientHeight / 2); this.crosshair.style.setProperty('--gap', `${(3 + px + this.kick * 5).toFixed(1)}px`); this.crosshair.style.opacity = !alive || w.id === 'tecolote' ? '0' : String(1 - this.sights * (body.slot < 2 ? 0.85 : 0)); }
    const g: Gauge = { weapon: w.id as WeaponId, slot: body.slot, ammo: body.slot === 0 ? body.ammo0 : body.ammo1, spare: body.slot === 0 ? body.spare0 : body.spare1, throws: body.throws, primary: body.primary, secondary: body.secondary, reloading: body.reload > 0, scope: scope && alive, aiming: body.aiming, watching }; const old = this.gauge.get(); if (!old || (Object.keys(g) as (keyof Gauge)[]).some((k) => g[k] !== old[k])) this.gauge.set(g);
  }

  /** The weapon in the player's own hands: drawn on top, so it never goes through a wall. */
  private viewmodel(b: typeof this.predictor.now, dt: number, show: boolean): void {
    const id = weaponIn(b, b.slot).id as WeaponId; const color = TEAMS[this.me?.team ?? 0]!.color; if (id + color !== this.held) { this.held = id + color; this.holder.clear(); this.gun = buildGun(id, color); this.holder.add(this.gun.root); this.draw = 0; this.arms = this.sleeves(this.gun, color, id); this.holder.add(this.arms); } this.holder.visible = show; if (!show || !this.gun) return;
    const ease = (r: number) => 1 - Math.exp(-r * dt); const speed = Math.hypot(b.vx, b.vz); if (b.grounded && b.slide === 0) this.walk += dt * speed * 1.55; const stride = Math.floor(this.walk / Math.PI); if (stride !== this.stride) { this.stride = stride; if (speed > 3 && !b.crouch) audio.step(); }
    this.sway.x += (MathUtils.clamp((this.input.yaw - this.lastLook.yaw) * 0.6, -0.05, 0.05) - this.sway.x) * ease(12); this.sway.y += (MathUtils.clamp((this.input.pitch - this.lastLook.pitch) * 0.6, -0.05, 0.05) - this.sway.y) * ease(12); this.lastLook = { yaw: this.input.yaw, pitch: this.input.pitch };
    const a = this.sights; const calm = 1 - a * 0.88; const bob = Math.min(1, speed / 7) * calm; const sprint = speed > 6.2 && b.grounded && b.slide === 0 ? 1 : 0; this.run += (sprint - this.run) * ease(10); const w = weaponIn(b, b.slot); const r = w.reload > 0 && b.reload > 0 ? 1 - b.reload / w.reload : 0; const dip = Math.sin(Math.min(1, r) * Math.PI); const melee = id === 'obsidiana'; const small = id === 'colibri' || id === 'pinata';
    this.holder.position.set(MathUtils.lerp(melee ? 0.24 : small ? 0.17 : 0.19, 0, a) + Math.cos(this.walk) * 0.011 * bob + this.sway.x * calm, MathUtils.lerp(melee ? -0.2 : small ? -0.22 : -0.24, -this.gun.sight, a) + Math.abs(Math.sin(this.walk)) * 0.011 * bob - this.sway.y * calm - (1 - this.draw) * 0.28 - dip * 0.09 + (b.grounded ? 0 : 0.012), MathUtils.lerp(small ? -0.6 : melee ? -0.55 : -0.62, small ? -0.5 : -0.48, a) + this.kick * (melee ? 0 : 0.045 + w.kick * 0.9));
    this.holder.rotation.set(this.kick * (melee ? 0 : 0.05 + w.kick * 1.6) * calm - (1 - this.draw) * 0.7 - dip * 0.42 - this.run * 0.2 + (melee ? 0.55 : 0) - this.swing * (melee || id === 'pinata' ? 1.15 : 0), this.run * 0.5 + this.sway.x * 1.6 + (melee ? 0.25 + this.swing * 0.9 : 0), dip * 0.4 + (melee ? -0.35 : 0) + this.sway.x * 1.2);
    this.gun.slide.position.z = this.kick * 0.035; this.gun.mag.position.y = r > 0.12 && r < 0.62 ? -Math.min(0.3, Math.min(r - 0.12, 0.62 - r) * 2) : 0;
  }
  private stride = 0; private run = 0; private shade = false;
  private sleeves(gun: Gun, color: number, id: WeaponId): Group {
    const g = new Group(); const glove = new MeshStandardMaterial({ color: 0x3a2a22, roughness: 0.8 }); const cloth = new MeshStandardMaterial({ color, roughness: 0.7 }); cloth.color.multiplyScalar(0.28);
    const arm = (hand: Vector3, elbow: Vector3) => { const palm = new Mesh(new CapsuleGeometry(0.029, 0.035, 5, 10), glove); palm.position.copy(hand); palm.rotation.z = 0.5; g.add(palm); const d = elbow.clone().sub(hand); const sleeve = new Mesh(new CapsuleGeometry(0.036, d.length(), 5, 12), cloth); sleeve.position.copy(hand).addScaledVector(d, 0.58); sleeve.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()); g.add(sleeve); };
    arm(new Vector3(0.005, -0.06, 0.02), new Vector3(0.13, -0.24, 0.32)); if (id !== 'obsidiana' && id !== 'pinata') arm(new Vector3(...gun.support).add(new Vector3(-0.015, -0.03, 0)), new Vector3(-0.2, -0.26, gun.support[2] + 0.3)); return g;
  }
  /** For automatic checks, in development only. */
  inspect() { const s = session.state; const { now: b } = this.predictor; return { phase: this.phase, tick: s?.tick, me: this.me && { x: this.me.x, z: this.me.z, hp: this.me.hp, kits: s?.kits, alive: this.me.alive, seq: this.me.seq, team: this.me.team }, body: { x: b.x, y: b.y, z: b.z, slot: b.slot, ammo: b.ammo0 }, drift: this.predictor.drift, calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles, fps: this.fps.get(), foes: [...(s?.fighters.entries() ?? [])].filter(([, f]) => f.team !== this.me?.team).map(([, f]) => ({ x: f.x, y: f.y, z: f.z, alive: f.alive })) }; }
  dispose(): void { this.disposed = true; cancelAnimationFrame(this.frame); session.onState = null; session.onFx = null; this.resize.disconnect(); this.input.dispose(); for (const { model } of this.models.values()) model.dispose(); this.arena.dispose(); this.renderer.dispose(); }
}
