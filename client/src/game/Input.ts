import { settings } from '../utils/settings';
import { Store } from '../utils/store';

const KEYS: Readonly<Record<string, string>> = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump', ShiftLeft: 'sprint', ShiftRight: 'sprint', /* not Ctrl: Ctrl+W closes the tab */ KeyC: 'crouch', KeyR: 'reload', Tab: 'board' };
/** Keyboard and mouse. Something pressed and released between two ticks still counts once. */
export class Input {
  yaw = 0; pitch = 0;
  readonly locked = new Store(false);
  readonly board = new Store(false);
  /** How much the sights slow the mouse down. */
  zoom = 1;
  private readonly held = new Set<string>(); private readonly pressed = new Set<string>(); private slot = -1; private readonly canvas: HTMLElement; private readonly off = new AbortController();
  constructor(canvas: HTMLElement) {
    this.canvas = canvas; const signal = this.off.signal;
    document.addEventListener('pointerlockchange', () => { const on = document.pointerLockElement === canvas; this.locked.set(on); if (!on) this.release(); }, { signal });
    document.addEventListener('mousemove', (e) => { if (!this.locked.get()) return; const k = (0.0022 * settings.get().sensitivity) / this.zoom; /* some browsers report one huge jump after locking */ if (Math.abs(e.movementX) > 600 || Math.abs(e.movementY) > 600) return; this.yaw -= e.movementX * k; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - e.movementY * k)); }, { signal });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    document.addEventListener('mousedown', (e) => { if (!this.locked.get()) return; e.preventDefault(); this.press(e.button === 0 ? 'fire' : e.button === 2 ? 'aim' : ''); }, { signal });
    document.addEventListener('mouseup', (e) => this.held.delete(e.button === 0 ? 'fire' : e.button === 2 ? 'aim' : ''), { signal });
    document.addEventListener('wheel', (e) => { if (this.locked.get() && Math.abs(e.deltaY) > 4) this.wheel(Math.sign(e.deltaY)); }, { signal, passive: true });
    window.addEventListener('keydown', (e) => { if (!this.locked.get()) return; const k = KEYS[e.code]; const n = /^Digit([1-4])$/.exec(e.code)?.[1]; if (k || n || e.code === 'KeyG') e.preventDefault(); if (e.repeat) return; if (n) this.slot = Number(n) - 1; if (e.code === 'KeyG') this.slot = 3; if (e.code === 'KeyQ') this.slot = 2; if (k === 'board') this.board.set(true); else if (k) this.press(k); }, { signal });
    window.addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k === 'board') this.board.set(false); else if (k) this.held.delete(k); }, { signal });
    window.addEventListener('blur', () => this.release(), { signal });
  }
  private turn = 0; private wheel(d: number): void { this.turn = d; }
  press(k: string): void { if (!k) return; this.held.add(k); this.pressed.add(k); }
  let(k: string): void { this.held.delete(k); }
  choose(slot: number): void { this.slot = slot; }
  release(): void { this.held.clear(); this.pressed.clear(); this.board.set(false); }
  lock(): void { try { void (this.canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => undefined); } catch { /* not allowed right now: the next click will */ } }
  read(current: number) {
    const on = (k: string) => this.held.has(k) || this.pressed.has(k); const slot = this.slot >= 0 ? this.slot : this.turn ? (current + this.turn + 3) % 3 : -1;
    const out = { forward: (on('up') ? 1 : 0) - (on('down') ? 1 : 0), side: (on('right') ? 1 : 0) - (on('left') ? 1 : 0), yaw: this.yaw, pitch: this.pitch, jump: on('jump'), sprint: on('sprint'), crouch: on('crouch'), fire: on('fire'), aim: on('aim'), reload: on('reload'), slot };
    this.pressed.clear(); this.slot = -1; this.turn = 0; return out;
  }
  dispose(): void { this.off.abort(); if (document.pointerLockElement === this.canvas) document.exitPointerLock(); }
}
