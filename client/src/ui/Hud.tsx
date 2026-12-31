import { useState } from 'react';
import { MATCH, TEAMS, WEAPONS, type WeaponId } from '@asalto/shared';
import type { Engine } from '../game/Engine';
import { session, type View } from '../net/Session';
import { useStore } from '../utils/store';
import { Controls, LoadoutPicker, SettingsForm, WeaponIcon } from './bits';
import { Board, Leave } from './Screens';

export function Hud({ view, engine, changedQuality }: { view: View; engine: Engine; changedQuality: boolean }) {
  const g = useStore(engine.gauge); const feed = useStore(engine.feed); const hurt = useStore(engine.hurt); const marker = useStore(engine.marker); const locked = useStore(engine.input.locked); const board = useStore(engine.input.board); const fps = useStore(engine.fps); const ping = useStore(session.ping);
  const { me, phase } = view; const mates = view.fighters.filter((f) => f.team === me.team && f.id !== me.id); const clock = `${Math.floor(view.seconds / 60)}:${String(view.seconds % 60).padStart(2, '0')}`; const w = g ? WEAPONS[g.weapon] : null; const low = me.alive && me.hp <= 30;
  const result = view.winner < 0 ? 'Asalto empatado' : view.winner === me.team ? 'Asalto ganado' : 'Asalto perdido';
  return <div className={`hud ${low ? 'low' : ''}`}>
    <div className="top">{[0, 1].map((i) => <div key={i} className={`side s${i}`} style={{ '--team': TEAMS[i]!.css } as React.CSSProperties}><div className="pips" role="img" aria-label={`${TEAMS[i]!.name}: ${view.score[i]} asaltos`}>{Array.from({ length: MATCH.roundsToWin }, (_, k) => <i key={k} className={k < view.score[i]! ? 'on' : ''} />)}</div><div className="heads">{view.fighters.filter((f) => f.team === i).map((f) => <span key={f.id} className={`${f.alive ? '' : 'out'} ${f.id === me.id ? 'me' : ''}`} title={f.name}>{f.name.slice(0, 2)}</span>)}</div></div>)}<div className="timer"><b className={phase === 'active' && view.seconds <= 10 ? 'late' : ''}>{phase === 'active' ? clock : '–'}</b><small>Asalto {view.round}</small></div></div>
    <ul className="feed">{feed.map((l) => <li key={l.key} className={l.mine ? 'mine' : ''}>{l.by !== l.on && <b style={{ color: TEAMS[l.byTeam]!.css }}>{l.by}</b>}<WeaponIcon id={l.w as WeaponId} />{l.head && <em title="En la cabeza">◎</em>}<b style={{ color: TEAMS[l.onTeam]!.css }}>{l.on}</b></li>)}</ul>
    {g?.scope && <div className="scope" />}
    <div className="crosshair" ref={(e) => { engine.crosshair = e; }}><i /><i /><i /><i /><s /></div>
    {marker && <div key={marker.key} className={`marker ${marker.kind}`}><i /><i /></div>}
    {hurt.map((h) => <div key={h.key} className="hurt" style={{ transform: `rotate(${h.angle}rad)` }}><i /></div>)}
    {phase === 'countdown' && <div className="banner"><small>Asalto {view.round}</small><b key={view.seconds} className="pop">{view.seconds}</b></div>}
    {phase === 'roundEnd' && <div className={`banner end ${view.winner < 0 ? '' : view.winner === me.team ? 'won' : 'lost'}`}><b>{result}</b><small>{view.score[0]} – {view.score[1]}</small></div>}
    {!me.alive && phase === 'active' && <div className="watching">Fuera de este asalto{g?.watching ? <> · viendo a <b>{g.watching}</b></> : null}</div>}
    {me.alive && g && w && <><div className="health"><b>{me.hp}</b><div><i style={{ width: `${me.hp}%` }} /></div></div>
      <div className="weapon"><div className="ammo">{g.reloading ? <span className="reloading">Recargando</span> : g.slot < 2 ? <><b className={g.ammo <= w.magazine * 0.25 ? 'few' : ''}>{g.ammo}</b><small>/ {g.spare}</small></> : <b>{g.slot === 3 ? g.throws : '∞'}</b>}</div><p>{w.name}</p>
        <ol>{([g.primary, g.secondary, 'obsidiana', 'pinata'] as WeaponId[]).map((id, i) => <li key={id} className={`${g.slot === i ? 'on' : ''} ${i === 3 && !g.throws ? 'used' : ''}`}><WeaponIcon id={id} /><kbd>{i + 1}</kbd></li>)}</ol></div></>}
    {mates.length > 0 && <ul className="mates">{mates.map((f) => <li key={f.id} className={f.alive ? '' : 'out'}><span>{f.name}</span><i><s style={{ width: `${f.alive ? f.hp : 0}%` }} /></i></li>)}</ul>}
    <div className="net">{fps} FPS · {ping} ms</div>
    {board && <Board view={view} />}
    {!locked && <Pause code={view.code} engine={engine} changedQuality={changedQuality} />}
  </div>;
}

function Pause({ code, engine, changedQuality }: { code: string; engine: Engine; changedQuality: boolean }) {
  const [tab, setTab] = useState<'' | 'armas' | 'ajustes' | 'controles'>('');
  return <div className="pause" onClick={(e) => { if (e.target === e.currentTarget) engine.input.lock(); }}><div className="panel"><button className="primary" onClick={() => engine.input.lock()}>Entrar al combate</button><p className="note">La partida no se detiene. Esc suelta el mouse.</p>{code && <p className="note">Código para que entren tus amigos: <b>{code}</b></p>}
    <nav>{([['armas', 'Equipo'], ['ajustes', 'Ajustes'], ['controles', 'Controles']] as const).map(([id, t]) => <button key={id} className={tab === id ? 'on' : ''} aria-expanded={tab === id} onClick={() => setTab(tab === id ? '' : id)}>{t}</button>)}<Leave text="Abandonar" /></nav>
    {tab === 'armas' && <><p className="note">El cambio llega en el próximo asalto.</p><LoadoutPicker onChange={(l) => session.send('loadout', l)} /></>}{tab === 'ajustes' && <><SettingsForm />{changedQuality && <p className="note">La calidad gráfica cambia en la próxima partida.</p>}</>}{tab === 'controles' && <Controls />}</div></div>;
}
