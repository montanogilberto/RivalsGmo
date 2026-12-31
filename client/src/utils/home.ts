import { session } from '../net/Session';
import { Store } from './store';

/** The games menu (manuGames), which opens this game. The only place that knows its address. */
export const homeUrl = (env: { VITE_HOME_URL?: string; DEV: boolean }): string => env.VITE_HOME_URL?.trim() || (env.DEV ? 'http://localhost:5194' : 'https://manugames.azurewebsites.net');
export const HOME = homeUrl(import.meta.env);

/** True from the tap until the page is gone, so nothing else can be pressed meanwhile. */
export const goingHome = new Store(false);

/** Leaves the match as the other exits do, and then opens the games menu in this same tab. The address never carries anything of the match. */
export async function goHome(): Promise<void> {
  if (goingHome.get()) return;
  goingHome.set(true);
  if (document.pointerLockElement) document.exitPointerLock();
  try { await session.leave(); } catch (e) { console.warn('[home]', e); }
  if (goingHome.get()) window.location.assign(HOME);
}
/** The games menu may take long to answer: the person can stay here instead. */
export function stayHere(): void { window.stop(); goingHome.set(false); }
/** The browser's Back button can bring this page back exactly as it was left. */
export function watchReturn(): () => void {
  const onShow = (e: PageTransitionEvent) => { if (e.persisted) goingHome.set(false); };
  window.addEventListener('pageshow', onShow); return () => window.removeEventListener('pageshow', onShow);
}
