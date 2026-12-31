import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

it('any gesture starts the sound, once, and brings it back when the browser pauses it', async () => {
  vi.useFakeTimers();
  const page = new EventTarget(); const made: { state: string; resume: ReturnType<typeof vi.fn> }[] = [];
  const node = (): object => ({ gain: { value: 0 }, connect: (to: object) => to });
  vi.stubGlobal('window', page);
  vi.stubGlobal('AudioContext', class {
    state = 'running'; sampleRate = 8000; destination = {}; resume = vi.fn(async () => { this.state = 'running'; });
    constructor() { made.push(this); }
    createGain = node; createDynamicsCompressor = node;
    createBuffer = (_: number, length: number) => ({ getChannelData: () => new Float32Array(length), copyToChannel: () => undefined });
  });
  const { audio } = await import('../src/game/Audio');
  audio.listen(); expect(made).toHaveLength(0);
  page.dispatchEvent(new Event('pointerup')); page.dispatchEvent(new Event('click')); expect(made).toHaveLength(1);
  expect(made[0]!.resume).not.toHaveBeenCalled();
  made[0]!.state = 'suspended'; made[0]!.resume.mockRejectedValueOnce(new Error('not allowed'));
  page.dispatchEvent(new Event('keydown')); await vi.advanceTimersByTimeAsync(0); expect(made[0]!.state).toBe('suspended');
  page.dispatchEvent(new Event('pointerdown')); expect(made[0]!.state).toBe('running'); expect(made).toHaveLength(1);
  vi.clearAllTimers(); vi.useRealTimers();
});
