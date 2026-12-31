import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { KITS, PRIMARIES, SECONDARIES, WEAPONS, type Loadout, type WeaponId } from '@asalto/shared';
import { change, settings, type Quality } from '../utils/settings';
import { isTouch } from '../utils/device';
import { useStore } from '../utils/store';

export const Spinner = () => <span className="spinner" aria-hidden="true" />;
export const Loader = ({ text }: { text: string }) => <div className="loader" role="status"><Spinner /><p>{text}</p></div>;
export function Button({ busy = false, children, disabled, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean; children: ReactNode }) { return <button {...rest} disabled={disabled || busy} aria-busy={busy}>{busy && <Spinner />}{children}</button>; }
export function Choice<T extends string | number>({ label, value, options, onChange, disabled }: { label: string; value: T; options: readonly { id: T; text: string; hint?: string }[]; onChange: (v: T) => void; disabled?: boolean }) {
  return <fieldset className="choice" disabled={disabled}><legend>{label}</legend><div>{options.map((o) => <button type="button" key={o.id} className={o.id === value ? 'on' : ''} aria-pressed={o.id === value} title={o.hint} onClick={() => onChange(o.id)}>{o.text}</button>)}</div></fieldset>;
}

const SHAPES: Readonly<Record<WeaponId, string>> = {
  cenzontle: 'M2 16h14v-3h6v-3h30v2h34v4H56v3H42l3 13h-9l-4-13h-6l-4 10h-7l3-10H4v3H2z',
  mapache: 'M2 19l16-7h26v-2h50v4H80v5H48v-2h-6l-6 4h-8l-4 9h-7l2-9-9 2-8 4z',
  tecolote: 'M2 17h16l4-3h10V9h-2V5h24v4h-2v5h46v3H56v3H42v6h-8v-6h-6l-4 10h-7l3-10H8l-6 4z',
  colibri: 'M28 10h34v2h10v2H62v5H46l-2 4h-5l-4 13h-9l4-15h-4z',
  abejorro: 'M12 12l12 1v-3h38v3h12v3H62v4h-8l2 15h-8l-2-14h-6l-4 11h-8l3-12h-7v-5l-12 1z',
  obsidiana: 'M4 17h18v-3h4l4-6 4 6 6-6 5 6 6-6 5 6 6-6 5 6 8-4 9 9-9 9-8-4-5 6-6-6-5 6-6-6-5 6-6-6-4 6-4-6h-4v-3H4z',
  pinata: 'M48 2l5 10 11-5-4 11 11 4-11 4 4 11-11-4-5 9-5-9-11 4 4-11-11-4 11-4-4-11 11 5z',
};
export const WeaponIcon = ({ id }: { id: WeaponId }) => <svg className="weapon-icon" viewBox="0 0 96 42" aria-hidden="true"><path d={SHAPES[id]} /></svg>;

const BARS: readonly [string, (id: WeaponId) => number][] = [
  ['Daño', (id) => Math.min(1, (WEAPONS[id].damage * WEAPONS[id].pellets) / 75)], ['Cadencia', (id) => Math.min(1, 2 / WEAPONS[id].cooldown)],
  ['Alcance', (id) => Math.min(1, WEAPONS[id].near / 45 + 0.12)], ['Precisión', (id) => 1 - Math.min(0.9, WEAPONS[id].aimSpread * 20)],
];
export function LoadoutPicker({ onChange, disabled }: { onChange?: (l: Loadout) => void; disabled?: boolean }) {
  const { loadout } = useStore(settings); const pick = (patch: Partial<Loadout>) => { const next = { ...loadout, ...patch }; change({ loadout: next }); onChange?.(next); };
  const row = (title: string, ids: readonly WeaponId[], key: keyof Loadout) => <div className="arms"><h3>{title}</h3><div className="cards">{ids.map((id) => (
    <button type="button" key={id} disabled={disabled} className={`card ${loadout[key] === id ? 'on' : ''}`} aria-pressed={loadout[key] === id} onClick={() => pick({ [key]: id })}>
      <WeaponIcon id={id} /><b>{WEAPONS[id].name}</b><small>{WEAPONS[id].blurb}</small><dl>{BARS.map(([n, f]) => <div key={n}><dt>{n}</dt><dd><i style={{ width: `${f(id) * 100}%` }} /></dd></div>)}</dl>
    </button>))}</div></div>;
  return <div className="picker">{row('Principal', PRIMARIES, 'primary')}{row('Secundaria', SECONDARIES, 'secondary')}<p className="also">Siempre llevas <b>Obsidiana</b> (cuerpo a cuerpo) y una <b>Piñata</b> (granada) por asalto. Si te hieren, pasa sobre un <b>{KITS.medkit.name.toLowerCase()}</b> (+{KITS.medkit.heals}) o una <b>{KITS.sphere.name.toLowerCase()}</b> (+{KITS.sphere.heals}) para recuperar vida.</p></div>;
}

export function SettingsForm() {
  const s = useStore(settings); const range = (label: string, key: 'sensitivity' | 'fov' | 'volume', min: number, max: number, step: number, show: (v: number) => string) => <label className="range"><span>{label}</span><input type="range" min={min} max={max} step={step} value={s[key]} onChange={(e) => change({ [key]: Number(e.target.value) })} /><output>{show(s[key])}</output></label>;
  return <div className="settings">{range('Sensibilidad', 'sensitivity', 0.1, 4, 0.05, (v) => v.toFixed(2))}{range('Campo de visión', 'fov', 60, 105, 1, (v) => `${v}°`)}{range('Volumen', 'volume', 0, 1, 0.05, (v) => `${Math.round(v * 100)} %`)}
    <Choice<Quality> label="Calidad gráfica" value={s.quality} options={[{ id: 'baja', text: 'Baja' }, { id: 'media', text: 'Media' }, { id: 'alta', text: 'Alta' }]} onChange={(quality) => change({ quality })} /></div>;
}
export const CONTROLS: readonly [string, string][] = [['W A S D', 'Moverte'], ['Mouse', 'Apuntar'], ['Clic', 'Disparar'], ['Clic derecho', 'Mira'], ['Shift', 'Correr'], ['Espacio', 'Saltar'], ['C', 'Agacharte; corriendo, barrerte'], ['R', 'Recargar'], ['1 2 3 / rueda', 'Cambiar de arma'], ['Q', 'Obsidiana'], ['G / 4', 'Piñata'], ['Tab', 'Marcador'], ['F', 'Pantalla completa']];
export const TOUCH_CONTROLS: readonly [string, string][] = [['Palanca izquierda', 'Moverte; a los lados también gira la vista; más allá del borde, correr'], ['Palanca derecha', 'Mirar y apuntar'], ['Arrastrar', 'También apunta, incluso desde Disparar'], ['Mira', 'Un toque la abre, otro la cierra'], ['Agachar', 'Un toque te agacha, otro te levanta; corriendo, barrerte'], ['Piñata', 'La toma; Disparar la lanza'], ['Armas', 'Toca una para cambiar']];
export const Controls = () => <dl className="controls">{(isTouch() ? TOUCH_CONTROLS : CONTROLS).map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}</dl>;
