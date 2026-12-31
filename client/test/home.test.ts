import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const { leave } = vi.hoisted(() => ({ leave: vi.fn(async () => undefined) }));
vi.mock('../src/net/Session', () => ({ session: { leave } }));
import { HOME, goHome, goingHome, homeUrl, stayHere } from '../src/utils/home';

const assign = vi.fn(); const stop = vi.fn(); const exitPointerLock = vi.fn();
beforeEach(() => { vi.clearAllMocks(); goingHome.set(false); vi.stubGlobal('window', { location: { assign }, stop }); vi.stubGlobal('document', { pointerLockElement: {}, exitPointerLock }); });
afterEach(() => vi.unstubAllGlobals());

it('the address of the games menu can be set, and has a default for each environment', () => {
  expect(homeUrl({ DEV: true })).toBe('http://localhost:5194');
  expect(homeUrl({ DEV: false, VITE_HOME_URL: ' ' })).toBe('https://manugames.azurewebsites.net');
  expect(homeUrl({ DEV: false, VITE_HOME_URL: 'https://otro.test' })).toBe('https://otro.test');
});
it('going home frees the mouse and closes the match before leaving the page, once', async () => {
  let closed = () => {}; leave.mockImplementationOnce(() => new Promise((r) => { closed = () => r(undefined); }));
  const going = goHome(); void goHome();
  expect(exitPointerLock).toHaveBeenCalledOnce(); expect(leave).toHaveBeenCalledOnce(); expect(assign).not.toHaveBeenCalled();
  closed(); await going; expect(assign.mock.calls).toEqual([[HOME]]);
});
it('a failed goodbye does not trap the person, and staying cancels the trip', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  leave.mockRejectedValueOnce(new Error('x')); await goHome(); expect(assign).toHaveBeenCalledOnce();
  goingHome.set(false); assign.mockClear(); const going = goHome(); stayHere(); await going;
  expect(stop).toHaveBeenCalledOnce(); expect(assign).not.toHaveBeenCalled();
});
