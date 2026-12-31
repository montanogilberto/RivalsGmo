import { goHome, goingHome } from '../utils/home';
import { useStore } from '../utils/store';
import { Button } from './bits';

/** Back to the games menu, outside this game. The exits to this game's own menu are apart. */
export function HomeButton({ disabled }: { disabled?: boolean }) {
  const busy = useStore(goingHome);
  return <Button type="button" className="quiet home" aria-label="Inicio: ir al menú de juegos" busy={busy} disabled={disabled} onClick={() => void goHome()}>{!busy && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 11.5h3V21h5.5v-6h3v6H19v-9.5h3z" /></svg>}Inicio</Button>;
}
