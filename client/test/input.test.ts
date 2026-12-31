import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Input } from '../src/game/Input';

const page = new EventTarget(); const stubDocument = () => Object.assign(new EventTarget(), { pointerLockElement: null, hidden: false });
beforeEach(() => { vi.stubGlobal('window', page); vi.stubGlobal('document', stubDocument()); vi.stubGlobal('matchMedia', () => ({ matches: true })); });
afterEach(() => vi.unstubAllGlobals());
const make = () => { const canvas = new EventTarget() as HTMLElement; const input = new Input(canvas); input.lock(); return { canvas, input }; };
const finger = (type: string, id: number, x: number, y: number) => Object.assign(new Event(type), { pointerId: id, pointerType: 'touch', clientX: x, clientY: y });

it('on a phone the match starts without capturing a mouse', () => { const { input } = make(); expect(input.locked.get()).toBe(true); input.pause(); expect(input.locked.get()).toBe(false); input.dispose(); });
it('the stick moves by degrees and runs only when pushed hard', () => {
  const { input } = make(); input.steer(0.5, 0.4, false); expect(input.read(0)).toMatchObject({ side: 0.5, forward: 0.4, sprint: false });
  input.steer(0, 1, true); expect(input.read(0)).toMatchObject({ forward: 1, sprint: true }); input.dispose();
});
it('a finger over the picture turns the view, and a tap never fires', () => {
  const { canvas, input } = make(); canvas.dispatchEvent(finger('pointerdown', 1, 100, 100)); page.dispatchEvent(finger('pointermove', 1, 140, 90));
  expect(input.yaw).toBeLessThan(0); expect(input.pitch).toBeGreaterThan(0); const { yaw } = input;
  page.dispatchEvent(finger('pointerup', 1, 140, 90)); page.dispatchEvent(finger('pointermove', 1, 300, 90)); expect(input.yaw).toBe(yaw);
  document.dispatchEvent(Object.assign(new Event('mousedown'), { button: 0 })); expect(input.read(0).fire).toBe(false); input.dispose();
});
it('a quick press counts once, and nothing stays pressed after falling or pausing', () => {
  const { input } = make(); input.press('fire'); input.let('fire'); expect(input.read(0).fire).toBe(true); expect(input.read(0).fire).toBe(false);
  input.press('fire'); input.toggleAim(); input.toggleCrouch(); input.steer(1, 1, true); input.release();
  expect(input.read(0)).toMatchObject({ fire: false, aim: false, crouch: false, sprint: false, forward: 0, side: 0 }); input.dispose();
});
it('the look stick turns the view, and the move stick turns it gently unless the player is aiming', () => {
  const { canvas, input } = make(); input.lookAround(1, 0); input.glide(0.1); const fast = -input.yaw; expect(fast).toBeGreaterThan(0);
  input.lookAround(0, -1); input.glide(0.1); expect(input.pitch).toBeGreaterThan(0); input.lookAround(0, 0);
  input.yaw = 0; input.steer(1, 0, false); input.glide(0.1); expect(input.yaw).toBeLessThan(0); expect(-input.yaw).toBeLessThan(fast);
  input.yaw = 0; input.steer(-1, 0, false); input.glide(0.1); expect(input.yaw).toBeGreaterThan(0);
  input.yaw = 0; input.press('fire'); input.glide(0.1); input.let('fire'); input.toggleAim(); input.glide(0.1); input.toggleAim();
  canvas.dispatchEvent(finger('pointerdown', 1, 100, 100)); input.glide(0.1); expect(input.yaw).toBe(0);
  input.lookAround(1, 1); input.release(); input.glide(0.1); expect(input.yaw).toBe(0); input.dispose();
});
