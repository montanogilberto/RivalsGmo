import { isTouch } from '../utils/device';
import { settings } from '../utils/settings';
import { Store } from '../utils/store';

const KEYS: Readonly<Record<string, string>> = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump', ShiftLeft: 'sprint', ShiftRight: 'sprint', /* not Ctrl: Ctrl+W closes the tab */ KeyC: 'crouch', KeyR: 'reload', Tab: 'board' };
/** Radians per pixel a finger drags. */
const TOUCH_SPEED = 0.0065;
/** Radians per second with the look stick pushed to its rim. */
const STICK_YAW = 2.8;
const STICK_PITCH = 1.5;
/** Radians per second the view turns by itself while the move stick points to one side, so one thumb is enough to get around. */
const FOLLOW_SPEED = 1.1;
/** Keyboard, mouse and touch. Something pressed and released between two ticks still counts once. */
export class Input {
  yaw = 0; pitch = 0;
  /** The player is in control: the mouse is captured or, on a phone, the match is not paused. */
  readonly locked = new Store(false);
  readonly board = new Store(false);
  /** Touch buttons that stay on until they are tapped again. */
  readonly aiming = new Store(false); readonly crouching = new Store(false);
  readonly touch = isTouch();
  private stick = { forward: 0, side: 0, hard: false }; private gaze = { x: 0, y: 0 }; private readonly fingers = new Map<number, { x: number; y: number }>();
  /** How much the sights slow the mouse down. */
  zoom = 1;
  private readonly held = new Set<string>(); private readonly pressed = new Set<string>(); private slot = -1; private readonly canvas: HTMLElement; private readonly off = new AbortController();
  constructor(canvas: HTMLElement) {
    this.canvas = canvas; const signal = this.off.signal;
    document.addEventListener('pointerlockchange', () => { const on = this.captured; this.locked.set(on); if (!on) this.release(); }, { signal });
    if (this.touch) this.listenTouch(signal);
    document.addEventListener('mousemove', (e) => { if (!this.captured) return; /* some browsers report one huge jump after locking */ if (Math.abs(e.movementX) > 600 || Math.abs(e.movementY) > 600) return; this.look(e.movementX, e.movementY, 0.0022); }, { signal });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    document.addEventListener('mousedown', (e) => { /* a tap also arrives as a click of the mouse */ if (!this.captured) return; e.preventDefault(); this.press(e.button === 0 ? 'fire' : e.button === 2 ? 'aim' : ''); }, { signal });
    document.addEventListener('mouseup', (e) => this.held.delete(e.button === 0 ? 'fire' : e.button === 2 ? 'aim' : ''), { signal });
    document.addEventListener('wheel', (e) => { if (this.locked.get() && Math.abs(e.deltaY) > 4) this.wheel(Math.sign(e.deltaY)); }, { signal, passive: true });
    window.addEventListener('keydown', (e) => { if (!this.locked.get()) return; const k = KEYS[e.code]; const n = /^Digit([1-4])$/.exec(e.code)?.[1]; if (k || n || e.code === 'KeyG') e.preventDefault(); if (e.repeat) return; if (n) this.slot = Number(n) - 1; if (e.code === 'KeyG') this.slot = 3; if (e.code === 'KeyQ') this.slot = 2; if (k === 'board') this.board.set(true); else if (k) this.press(k); }, { signal });
    window.addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k === 'board') this.board.set(false); else if (k) this.held.delete(k); }, { signal });
    window.addEventListener('blur', () => this.release(), { signal });
  }
  private get captured(): boolean { return document.pointerLockElement === this.canvas; }
  private look(dx: number, dy: number, speed: number): void { const k = (speed * settings.get().sensitivity) / this.zoom; this.yaw -= dx * k; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - dy * k)); }
  /** Dragging a finger over the picture turns the view. */
  private listenTouch(signal: AbortSignal): void {
    const { fingers, canvas } = this;
    canvas.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' && this.locked.get()) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); }, { signal });
    window.addEventListener('pointermove', (e) => { const f = fingers.get(e.pointerId); if (!f) return; this.drag(e.clientX - f.x, e.clientY - f.y); f.x = e.clientX; f.y = e.clientY; }, { signal });
    for (const end of ['pointerup', 'pointercancel'] as const) window.addEventListener(end, (e) => fingers.delete(e.pointerId), { signal });
    // A call or another app: come back to the pause panel, not to a fight already lost.
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); }, { signal });
  }
  /** A finger moved this many pixels. */
  drag(dx: number, dy: number): void { if (this.locked.get()) this.look(dx, dy, TOUCH_SPEED); }
  /** The stick, -1..1 on each axis. Pushing it hard runs. */
  steer(side: number, forward: number, hard: boolean): void { this.stick = { forward, side, hard }; }
  /** The look stick, -1..1 on each axis, down positive. */
  lookAround(x: number, y: number): void { this.gaze = { x, y }; }
  /** Call every frame the player has control: turns the view with the look stick or, as in Super GMO, gently along with the move stick. */
  glide(dt: number): void {
    if (!this.locked.get()) return; const { gaze: { x, y }, stick: { side } } = this;
    // Squared: small pushes aim finely.
    if (x !== 0 || y !== 0) { const push = Math.hypot(x, y) * dt; this.look(x * push * STICK_YAW, y * push * STICK_PITCH, 1); }
    // Never against the player's own aim.
    else if (side !== 0 && !this.held.has('fire') && !this.aiming.get() && this.fingers.size === 0) this.look(side * dt, 0, FOLLOW_SPEED);
  }
  toggleAim(): void { this.aiming.set(!this.aiming.get()); }
  toggleCrouch(): void { this.crouching.set(!this.crouching.get()); }
  /** Back on their feet, for a new round. */
  stand(): void { this.aiming.set(false); this.crouching.set(false); }
  private turn = 0; private wheel(d: number): void { this.turn = d; }
  press(k: string): void { if (!k) return; if (k === 'jump') this.crouching.set(false); this.held.add(k); this.pressed.add(k); }
  let(k: string): void { this.held.delete(k); }
  choose(slot: number): void { this.slot = slot; this.aiming.set(false); }
  release(): void { this.held.clear(); this.pressed.clear(); this.board.set(false); this.fingers.clear(); this.steer(0, 0, false); this.lookAround(0, 0); this.stand(); }
  lock(): void { if (this.touch) { this.locked.set(true); return; } try { void (this.canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => undefined); } catch { /* not allowed right now: the next click will */ } }
  /** Lets go of the mouse or, on a phone, opens the pause panel. */
  pause(): void { this.release(); if (this.captured) document.exitPointerLock(); else this.locked.set(false); }
  read(current: number) {
    const on = (k: string) => this.held.has(k) || this.pressed.has(k); const { stick } = this; const slot = this.slot >= 0 ? this.slot : this.turn ? (current + this.turn + 3) % 3 : -1;
    const out = { forward: (on('up') ? 1 : 0) - (on('down') ? 1 : 0) + stick.forward, side: (on('right') ? 1 : 0) - (on('left') ? 1 : 0) + stick.side, yaw: this.yaw, pitch: this.pitch, jump: on('jump'), sprint: on('sprint') || stick.hard, crouch: on('crouch') || this.crouching.get(), fire: on('fire'), aim: on('aim') || this.aiming.get(), reload: on('reload'), slot };
    this.pressed.clear(); this.slot = -1; this.turn = 0; return out;
  }
  dispose(): void { this.off.abort(); if (this.captured) document.exitPointerLock(); }
}
