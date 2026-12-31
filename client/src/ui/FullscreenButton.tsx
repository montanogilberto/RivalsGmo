import { useEffect, useState } from 'react';
import { canFullscreen, fullscreen, toggleFullscreen, watchFullscreen } from '../utils/fullscreen';
import { useStore } from '../utils/store';

/** Opens and closes full screen. Not shown where the browser doesn't offer it, such as on an iPhone. */
export function FullscreenButton() {
  const on = useStore(fullscreen); const [failed, setFailed] = useState(false);
  if (!canFullscreen()) return null;
  return <button className="fullscreen" aria-pressed={on} onClick={() => { toggleFullscreen().then(() => setFailed(false), () => setFailed(true)); }}>{failed ? 'No se pudo abrir' : on ? 'Salir de pantalla completa' : 'Pantalla completa'}</button>;
}

/** Once for the whole app: the F key, which also works while the game holds the mouse, and turning the phone. */
export function FullscreenKeeper() {
  useEffect(() => watchFullscreen(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.code === 'KeyF' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target instanceof HTMLInputElement)) toggleFullscreen().catch(() => undefined); };
    addEventListener('keydown', onKey); return () => removeEventListener('keydown', onKey);
  }, []);
  return null;
}
