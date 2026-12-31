import { useEffect, useRef, useState } from 'react';
import { session } from '../net/Session';
import type { Engine } from '../game/Engine';
import { useStore } from '../utils/store';
import { goingHome, stayHere, watchReturn } from '../utils/home';
import { invitedTo, wantsToInvite } from '../utils/invite';
import { settings } from '../utils/settings';
import { Loader } from './bits';
import { FullscreenKeeper } from './FullscreenButton';
import { Hud } from './Hud';
import { Menu } from './Menu';
import { Lobby, LoadoutScreen, Results } from './Screens';

export function App() { return <><FullscreenKeeper /><Pages /></>; }

function Pages() {
  const status = useStore(session.status); const view = useStore(session.view);
  const [invited, setInvited] = useState(''); const leaving = useStore(goingHome);
  useEffect(() => watchReturn(), []);
  useEffect(() => {
    /** An invitation link goes straight into its room, and '#invitar' into a new one, once: a reload must not do it again. */
    const accept = async () => {
      const code = invitedTo(window.location.hash); if ((!code && !wantsToInvite(window.location.hash)) || session.status.get() !== 'off') return;
      history.replaceState(null, '', window.location.pathname);
      const { name, character, loadout } = settings.get(); setInvited(code ? 'Entrando a la sala…' : 'Creando tu sala…');
      const me = { name: name.trim() || 'Jugador', character, ...loadout };
      await (code ? session.visit(code, me) : session.invite(me)); setInvited('');
    };
    const onHash = () => void accept();
    void session.restore().then(accept); window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  if (leaving) return <main className="center"><Loader text="Abriendo el menú de juegos…" /><button className="quiet" onClick={stayHere}>Quedarme aquí</button></main>;
  if (!view && invited) return <main className="center"><Loader text={invited} /></main>;
  if (!view) return status === 'reconnecting' ? <main className="center"><Loader text="Volviendo a tu partida…" /></main> : <Menu />;
  return <Game key={view.map} map={view.map} />;
}

function Game({ map }: { map: string }) {
  const canvas = useRef<HTMLCanvasElement>(null); const [engine, setEngine] = useState<Engine | null>(null); const [failed, setFailed] = useState(false);
  const view = useStore(session.view); const status = useStore(session.status); const { quality } = useStore(settings); const [built] = useState(quality);
  useEffect(() => {
    let gone = false; let made: Engine | null = null;
    // Loaded apart, so the menu opens without waiting for the 3D engine.
    import('../game/Engine').then(({ Engine }) => Engine.create(canvas.current!, map)).then((e) => { if (gone) { e.dispose(); return; } made = e; setEngine(e); if (import.meta.env.DEV) (window as unknown as { asalto: Engine }).asalto = e; }).catch((e: unknown) => { console.error('[game]', e); if (!gone) setFailed(true); });
    return () => { gone = true; made?.dispose(); };
  }, [map]);
  if (!view) return null;
  const { phase } = view;
  return (
    <div className="game">
      <canvas ref={canvas} onClick={() => { if (engine && phase !== 'waiting' && phase !== 'loadout' && phase !== 'results') engine.input.lock(); }} />
      {failed ? <div className="cover center"><p className="big">Tu navegador no pudo iniciar los gráficos 3D.</p><p>Activa la aceleración por hardware o prueba con otro navegador.</p><button onClick={() => void session.leave()}>Volver al menú</button></div>
        : phase === 'waiting' ? <Lobby view={view} />
        : !engine ? <div className="cover center"><Loader text="Preparando la arena…" /></div>
        : phase === 'loadout' ? <LoadoutScreen view={view} engine={engine} />
        : phase === 'results' ? <Results view={view} engine={engine} />
        : <Hud view={view} engine={engine} changedQuality={quality !== built} />}
      {status === 'reconnecting' && <div className="cover center"><Loader text="Se cortó la conexión. Reconectando…" /></div>}
    </div>
  );
}
