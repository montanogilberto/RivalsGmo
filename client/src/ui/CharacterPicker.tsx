import { CHARACTERS, CHARACTER_IDS, type CharacterId } from '@asalto/shared';
import chaman from '../assets/characters/heroes/chaman.webp';
import gael from '../assets/characters/heroes/gael.webp';
import gilbertito from '../assets/characters/heroes/gilbertito.webp';
import robot from '../assets/characters/heroes/robot.webp';
import trol from '../assets/characters/heroes/trol.webp';
import { change, settings } from '../utils/settings';
import { useStore } from '../utils/store';
import { FACES } from './Avatar';

const HEROES: Readonly<Record<CharacterId, string>> = { gael, gilbertito, trol, chaman, robot };
/** The chosen character, whole and large. */
export function Hero() {
  const { character } = useStore(settings);
  return <><img key={character} src={HEROES[character]} alt="" width="640" height="800" /><p aria-live="polite"><small>Tu personaje</small><b>{CHARACTERS[character]}</b></p></>;
}

/** The only choice of looks: the body in the arena and the face beside the name. */
export function CharacterPicker({ disabled, onChange }: { disabled?: boolean; onChange?: (id: CharacterId) => void }) {
  const { character } = useStore(settings);
  return <fieldset className="characters" disabled={disabled}><legend>Elige tu personaje</legend><div>{CHARACTER_IDS.map((id) => (
    <button type="button" key={id} className={id === character ? 'on' : ''} aria-pressed={id === character} onClick={() => { change({ character: id }); onChange?.(id); }}><img src={FACES[id]} alt="" width="256" height="256" /><span>{CHARACTERS[id]}</span></button>))}</div></fieldset>;
}
