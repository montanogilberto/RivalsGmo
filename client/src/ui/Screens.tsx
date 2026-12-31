import { useEffect, useState } from 'react';
import { MAPS, TEAMS, allowsBots, type MapId } from '@asalto/shared';
import { audio } from '../game/Audio';
import type { Engine } from '../game/Engine';
import { session, type FighterView, type View } from '../net/Session';
import { canShare, copyText, inviteLink, inviteMessage, shareInvite, smsUrl, whatsappUrl } from '../utils/invite';
import { settings } from '../utils/settings';
import { Avatar } from './Avatar';
import { CharacterPicker } from './CharacterPicker';
import { HomeButton } from './HomeButton';
import { Button, LoadoutPicker, Loader, Spinner } from './bits';

function Leave({ text = 'Salir' }: { text?: string }) { const [busy, setBusy] = useState(false); return <Button className="quiet" busy={busy} onClick={() => { setBusy(true); void session.leave(); }}>{text}</Button>; }

function Invite({ code }: { code: string }) {
  const [note, setNote] = useState(''); const [sharing, setSharing] = useState(false); const local = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const message = inviteMessage(code, inviteLink(code, window.location.href));
  const copy = async () => setNote(await copyText(message) ? 'Invitación copiada. Pégala en WhatsApp o SMS.' : 'No se pudo copiar. Selecciona el texto y cópialo.');
  const share = async () => { setSharing(true); try { if (!await shareInvite(message)) await copy(); } finally { setSharing(false); } };
  return <section className="invite" aria-label="Invitar"><h3>Invitar</h3>
    <p className="preview">{message}</p>
    <div className="pair">{canShare() && <Button busy={sharing} onClick={() => void share()}>Compartir</Button>}<a className="button" href={whatsappUrl(message)} target="_blank" rel="noopener noreferrer">WhatsApp</a><a className="button" href={smsUrl(message)}>SMS</a><button onClick={() => void copy()}>Copiar</button></div>
    <p className="note" role="status">{note || (local ? 'Estás en localhost: este enlace solo abre en esta computadora.' : 'El enlace entra directo a esta sala.')}</p></section>;
}

export function Lobby({ view }: { view: View }) {
  const [copied, setCopied] = useState(false); const [busy, setBusy] = useState(false); const total = view.size * 2;
  return <div className="cover center lobby">
    {view.code ? <><p className="note">Comparte este código</p><button className="code" onClick={() => { navigator.clipboard?.writeText(view.code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => undefined); }}>{view.code}</button><p className="note" role="status">{copied ? 'Copiado' : 'Toca el código para copiarlo'}</p><Invite code={view.code} /></> : <Loader text="Entrando a la partida…" />}
    <h2>{view.size} vs {view.size} · {view.fighters.length} de {total}</h2>
    <div className="sides">{TEAMS.map((t, i) => <ul key={t.id} style={{ '--team': t.css } as React.CSSProperties}><li className="head">{t.name}</li>{Array.from({ length: view.size }, (_, k) => { const f = view.fighters.filter((x) => x.team === i)[k]; return <li key={k} className={f ? '' : 'empty'}>{f ? <><Avatar of={f} />{f.name}{f.id === view.me.id && ' (tú)'}</> : 'Libre'}</li>; })}</ul>)}</div>
    {view.code && <CharacterPicker onChange={(id) => session.send('character', id)} />}
    {view.code && (view.me.host ? <Button className="primary" busy={busy} disabled={!allowsBots(view.size) && view.fighters.length < total} onClick={() => { setBusy(true); session.send('start'); }}>{view.fighters.length >= total ? 'Empezar' : allowsBots(view.size) ? 'Empezar con bots' : `Faltan ${total - view.fighters.length} para empezar`}</Button> : <p className="waiting"><Spinner /> El anfitrión empieza la partida</p>)}
    {allowsBots(view.size) && <p className="note">Quien llegue después entra con el mismo código y toma el lugar de un bot.</p>}
    <Leave />
  </div>;
}

export function LoadoutScreen({ view, engine }: { view: View; engine: Engine }) {
  const { ready } = view.me;
  return <div className="cover loadout"><header><div><p className="note">{MAPS[view.map as MapId].name} · {view.size} vs {view.size}</p><h2>Elige tu equipo</h2></div><b className="clock" aria-label="Segundos para empezar">{view.seconds}</b></header>
    <LoadoutPicker disabled={ready} onChange={(l) => session.send('loadout', l)} />
    <footer><Leave /><Button className="primary" busy={ready} onClick={() => { audio.start(); session.send('loadout', settings.get().loadout); session.send('ready'); engine.input.lock(); }}>{ready ? 'Esperando a los demás' : 'Listo'}</Button></footer></div>;
}

export function Board({ view }: { view: View }) {
  const order = (a: FighterView, b: FighterView) => b.kills - a.kills || a.deaths - b.deaths || b.damage - a.damage;
  return <div className="board">{TEAMS.map((t, i) => <table key={t.id} style={{ '--team': t.css } as React.CSSProperties}><thead><tr><th scope="col">{t.name} · {view.score[i]}</th><th scope="col" title="Eliminaciones">E</th><th scope="col" title="Muertes">M</th><th scope="col" title="Asistencias">A</th><th scope="col">Daño</th></tr></thead>
    <tbody>{view.fighters.filter((f) => f.team === i).sort(order).map((f) => <tr key={f.id} className={`${f.id === view.me.id ? 'me' : ''} ${f.alive || view.phase === 'results' ? '' : 'out'}`}><td><Avatar of={f} />{f.name}{f.bot && <small> bot</small>}{!f.connected && <small> sin conexión</small>}</td><td>{f.kills}</td><td>{f.deaths}</td><td>{f.assists}</td><td>{f.damage}</td></tr>)}</tbody></table>)}</div>;
}

export function Results({ view, engine }: { view: View; engine: Engine }) {
  const { me } = view; const draw = view.winner < 0; const won = view.winner === me.team; const people = view.fighters.filter((f) => !f.bot); const ready = people.filter((f) => f.ready).length;
  const best = [...view.fighters].sort((a, b) => b.damage - a.damage)[0];
  useEffect(() => engine.input.pause(), [engine]);
  return <div className="cover center results"><p className={`verdict ${draw ? '' : won ? 'won' : 'lost'}`}>{draw ? 'Empate' : won ? 'Victoria' : 'Derrota'}</p><p className="score"><span style={{ color: TEAMS[0].css }}>{view.score[0]}</span> – <span style={{ color: TEAMS[1].css }}>{view.score[1]}</span></p>
    <Board view={view} />{best && <p className="note">Más daño: <b>{best.name}</b>, {best.damage}</p>}
    <div className="pair"><HomeButton /><Leave text="Volver al menú" /><Button className="primary" busy={me.ready} onClick={() => { engine.input.release(); session.send('ready'); }}>{me.ready ? `Esperando (${ready} de ${people.length})` : 'Revancha'}</Button></div><p className="note">La sala se cierra en {view.seconds} s</p></div>;
}
export { Leave };
