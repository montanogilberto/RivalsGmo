import type { WeaponId } from '@asalto/shared';
import { settings } from '../utils/settings';
import { renderBlast, type Blast } from './gunshots';

const GUNS: Partial<Record<WeaponId, { blast: Blast; rate: number; vol: number }>> = { cenzontle: { blast: 'rifle', rate: 1, vol: 0.5 }, mapache: { blast: 'spread', rate: 1, vol: 0.75 }, tecolote: { blast: 'heavy', rate: 0.9, vol: 0.8 }, colibri: { blast: 'rifle', rate: 1.35, vol: 0.42 }, abejorro: { blast: 'rifle', rate: 1.6, vol: 0.32 } };
const TAKES: readonly Blast[] = ['rifle', 'heavy', 'spread', 'boom', 'reload', 'rifle', 'rifle'];
export interface Place { distance: number; pan: number }

/** All sound is computed here: recordings of noise for the shots (from Super GMO) and wooden marimba bars for everything else. */
class Audio {
  private ctx: AudioContext | null = null; private out: GainNode | null = null; private readonly takes = new Map<Blast, AudioBuffer[]>(); private noise: AudioBuffer | null = null;
  /** Browsers allow sound only after a touch, click or key, and may pause it when the app is left: any of them, on any screen, starts it or brings it back. */
  listen(): void { for (const e of ['pointerdown', 'pointerup', 'click', 'keydown'] as const) window.addEventListener(e, this.start, { capture: true, passive: true }); }
  private readonly start = (): void => {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => { /* not allowed yet: the next gesture tries again */ }); return; }
    const ctx = this.ctx = new AudioContext(); const squeeze = ctx.createDynamicsCompressor(); this.out = ctx.createGain(); this.out.connect(squeeze).connect(ctx.destination); const level = () => { this.out!.gain.value = settings.get().volume; }; level(); settings.subscribe(level);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    let i = 0; const next = () => { const name = TAKES[i++]; if (!name) return; const data = renderBlast(name, ctx.sampleRate); const b = ctx.createBuffer(1, data.length, ctx.sampleRate); b.copyToChannel(data, 0); this.takes.set(name, [...(this.takes.get(name) ?? []), b]); setTimeout(next, 10); }; next();
  };
  private play(buffer: AudioBuffer | null | undefined, vol: number, rate: number, at?: Place, low?: number, seconds?: number): void {
    const { ctx, out } = this; if (!ctx || !out || !buffer) return; const s = ctx.createBufferSource(); s.buffer = buffer; s.playbackRate.value = rate * (0.97 + Math.random() * 0.06); const g = ctx.createGain(); g.gain.value = vol * (at ? 1 / (1 + (at.distance / 9) ** 1.3) : 1); let node: AudioNode = s;
    const cut = low ?? (at ? Math.max(900, 16000 / (1 + at.distance / 8)) : 0); if (cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; node = node.connect(f); } if (at) { const p = ctx.createStereoPanner(); p.pan.value = at.pan * 0.8; node = node.connect(p); }
    if (seconds) { g.gain.setValueAtTime(g.gain.value, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds); } node.connect(g).connect(out); s.start(); if (seconds) s.stop(ctx.currentTime + seconds);
  }
  private take(name: Blast): AudioBuffer | undefined { const t = this.takes.get(name); return t?.[Math.floor(Math.random() * t.length)]; }
  shot(w: WeaponId, at?: Place): void { const g = GUNS[w]; if (g) this.play(this.take(g.blast), g.vol, g.rate, at); else this.play(this.noise, 0.35, 0.9, at, 2600, 0.16); }
  boom(at: Place): void { this.play(this.take('boom'), 1, 1, at); }
  reload(at?: Place): void { this.play(this.take('reload'), 0.3, 1.1, at); }
  step(at?: Place): void { this.play(this.noise, at ? 0.55 : 0.12, 0.35, at, 700, 0.09); }
  /** One bar of a marimba. */
  private bar(f: number, vol: number, delay = 0): void { const { ctx, out } = this; if (!ctx || !out) return; const t = ctx.currentTime + delay; for (const [k, v, fall] of [[1, 1, 0.5], [3.93, 0.3, 0.12], [9.2, 0.1, 0.05]] as const) { const o = ctx.createOscillator(); const g = ctx.createGain(); o.frequency.value = f * k; g.gain.setValueAtTime(vol * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + fall); o.connect(g).connect(out); o.start(t); o.stop(t + fall); } }
  hit(head: boolean): void { this.bar(head ? 1480 : 990, 0.28); if (head) this.bar(2220, 0.16, 0.03); }
  kill(): void { [659, 880, 1319].forEach((f, i) => this.bar(f, 0.3, i * 0.06)); }
  hurt(): void { this.play(this.noise, 0.5, 0.25, undefined, 420, 0.18); }
  heal(at?: Place): void { const vol = 0.3 / (1 + ((at?.distance ?? 0) / 9) ** 1.3); [523, 784, 1047].forEach((f, i) => this.bar(f, vol, i * 0.07)); }
  empty(): void { this.bar(1900, 0.1); }
  tick(last: boolean): void { this.bar(last ? 1047 : 523, 0.35); }
  round(won: boolean | null): void { (won === null ? [523, 523] : won ? [523, 659, 784, 1047] : [523, 466, 392, 311]).forEach((f, i) => this.bar(f, 0.35, i * 0.11)); }
}
export const audio = new Audio();
