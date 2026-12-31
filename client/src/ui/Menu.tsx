import { useState, type FormEvent } from 'react';
import { BOT_SIZES, GAME_NAME, MAPS, MAP_IDS, PUBLIC_SIZE, TEAM_SIZES, allowsBots, type BotLevel, type JoinKind, type MapId, type TeamSize } from '@asalto/shared';
import { audio } from '../game/Audio';
import { session } from '../net/Session';
import { isTouch } from '../utils/device';
import { change, settings } from '../utils/settings';
import { useStore } from '../utils/store';
import { CharacterPicker, Hero } from './CharacterPicker';
import { FullscreenButton } from './FullscreenButton';
import { HomeButton } from './HomeButton';
import { Online } from './Online';
import { Button, Choice, Controls, LoadoutPicker, SettingsForm } from './bits';

type Tab = 'jugar' | 'armas' | 'ajustes';
const OTHERS: readonly { id: JoinKind; title: string; text: string }[] = [
  { id: 'private', title: 'Sala privada', text: 'Juega con tus amigos por enlace o código' },
  { id: 'bots', title: 'Práctica', text: 'Tú solo, contra bots' },
];

export function Menu() {
  const error = useStore(session.error); const busy = useStore(session.status) !== 'off';
  const [tab, setTab] = useState<Tab>('jugar');
  return (
    <main className="menu">
      <header><div className="logo" aria-hidden="true"><i /><i /><i /><i /><s /></div><div><h1>{GAME_NAME}</h1><p>Duelos en primera persona. Gana quien tome cinco asaltos.</p></div></header>
      <nav>{([['jugar', 'Jugar'], ['armas', 'Equipo'], ['ajustes', 'Ajustes']] as const).map(([id, text]) => <button key={id} className={tab === id ? 'on' : ''} aria-current={tab === id} onClick={() => setTab(id)}>{text}</button>)}<HomeButton disabled={busy} /></nav>
      <Online />
      {error && <p className="error" role="alert">{error}</p>}
      {tab === 'jugar' && <PlayForm />}
      {tab === 'armas' && <section className="panel"><LoadoutPicker /></section>}
      {tab === 'ajustes' && <section className="play"><div className="panel"><h2>Ajustes</h2><SettingsForm /><FullscreenButton /></div><div className="panel"><h2>Controles</h2><Controls /></div></section>}
      <footer>{isTouch() ? 'Gira tu teléfono para jugar en horizontal.' : 'Se juega con teclado y mouse, o desde un teléfono.'}</footer>
    </main>
  );
}

/** Play drops you straight into a public game; private rooms and practice open their own view, each with one main button. */
function PlayForm() {
  const { name, character, loadout } = useStore(settings); const busy = useStore(session.status) !== 'off';
  const [inviting, setInviting] = useState(false); const [way, setWay] = useState<JoinKind>('quick'); const [hasCode, setHasCode] = useState(false); const [code, setCode] = useState('');
  const [picked, setSize] = useState<TeamSize>(3); const [level, setLevel] = useState<BotLevel>('normal'); const [map, setMap] = useState<MapId | ''>('');
  const entering = way === 'private' && hasCode; const sizes = way === 'private' ? TEAM_SIZES : BOT_SIZES; const size = sizes.includes(picked) ? picked : BOT_SIZES[0]!; const bots = allowsBots(size); const custom = way !== 'quick' && !entering;
  const submit = (e: FormEvent) => {
    e.preventDefault(); if (busy || (entering && code.length !== 6)) return;
    audio.start(); setInviting(false);
    // Arena and bot level travel only when they are on screen: a quick game must not inherit a hidden choice.
    void session.join({ kind: way, size: way === 'quick' ? PUBLIC_SIZE : size, ...(custom ? { ...(bots ? { level } : {}), ...(map ? { map } : {}) } : {}), name: name.trim() || 'Jugador', character, ...loadout }, entering ? code : undefined);
  };
  /** One tap: a private room with room for bots, which opens on its invitation. */
  const invite = () => { audio.start(); setInviting(true); void session.join({ kind: 'private', size: 3, level: 'normal', name: name.trim() || 'Jugador', character, ...loadout }); };
  // The last name and character are remembered: a quick game is one tap, so its button goes before the choices.
  const submitButton = <Button type="submit" className={`primary ${way === 'quick' ? 'huge' : ''}`} busy={busy && !inviting} disabled={busy || (entering && code.length !== 6)}>{way === 'quick' ? 'Jugar' : way === 'bots' ? 'Empezar práctica' : entering ? 'Entrar a la sala' : 'Crear sala'}</Button>;
  return (
    <form className="panel start" onSubmit={submit}>
      {way !== 'quick' && <div className="back"><button type="button" className="quiet" disabled={busy} onClick={() => setWay('quick')}>← Volver</button><h2>{OTHERS.find((o) => o.id === way)?.title}</h2></div>}
      <div className="hero"><label className="field"><span>Tu nombre</span><input value={name} maxLength={14} placeholder="Jugador" autoComplete="off" disabled={busy} onChange={(e) => change({ name: e.target.value })} /></label><Hero /></div>
      {way === 'quick' && <>{submitButton}<div className="pair"><Button type="button" busy={busy && inviting} disabled={busy} onClick={invite}>Invitar</Button><button type="button" disabled={busy} onClick={() => { setWay('private'); setHasCode(true); }}>Tengo un código</button></div></>}
      <CharacterPicker disabled={busy} />
      {way === 'private' && <Choice label="Sala" value={hasCode ? 'enter' : 'create'} disabled={busy} options={[{ id: 'create', text: 'Crear una sala' }, { id: 'enter', text: 'Tengo un código' }]} onChange={(v) => setHasCode(v === 'enter')} />}
      {entering
        ? <label className="field"><span>Código de la sala (6 caracteres)</span><input className="room-code" value={code} maxLength={6} autoComplete="off" autoFocus disabled={busy} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} /></label>
        : way !== 'quick' && <Choice label="Tamaño de los equipos" value={size} disabled={busy} options={sizes.map((n) => ({ id: n, text: `${n} vs ${n}` }))} onChange={setSize} />}
      {custom && <>
        {bots && <Choice<BotLevel> label="Dificultad de los bots" value={level} disabled={busy} options={[{ id: 'facil', text: 'Fácil' }, { id: 'normal', text: 'Normal' }, { id: 'dificil', text: 'Difícil' }]} onChange={setLevel} />}
        <Choice<MapId | ''> label="Arena" value={map} disabled={busy} options={[{ id: '', text: 'Al azar' }, ...MAP_IDS.map((id) => ({ id, text: MAPS[id].name, hint: MAPS[id].blurb }))]} onChange={setMap} />
      </>}
      {way !== 'quick' && submitButton}
      {way === 'quick' && <p className="note">Entras de inmediato a la partida pública, con todos los que estén jugando: hasta {PUBLIC_SIZE * 2} personas. Los bots ocupan los lugares libres y salen conforme llegan personas.</p>}
      {way === 'private' && !entering && <p className="note">{`Te daremos un enlace y un código para invitar. ${bots ? 'Los bots ocupan los lugares libres y salen conforme llegan tus amigos.' : 'Este tamaño se juega sin bots: empieza cuando estén todos.'}`}</p>}
      {way === 'quick' && <fieldset className="ways" disabled={busy}><legend>Otras formas de jugar</legend><div>{OTHERS.map((o) => <button type="button" key={o.id} onClick={() => { setWay(o.id); setHasCode(false); }}><b>{o.title}</b><small>{o.text}</small></button>)}</div></fieldset>}
    </form>
  );
}
