import { useEffect, useState } from 'react';
import { SERVER } from '../net/Session';
import { Spinner } from './bits';

/** Random and only for this page load: it counts people without knowing who they are. */
const ID = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

/** How many people have the game open, in the menu or in a match. */
export function Online() {
  const [people, setPeople] = useState<number | null>(null); const [failed, setFailed] = useState(false);
  useEffect(() => {
    let gone = false;
    const ask = async () => {
      try { const r = await fetch(`${SERVER}/online?id=${ID}`); if (!r.ok) throw new Error(String(r.status)); const o = await r.json() as { people: number }; if (!gone) { setPeople(o.people); setFailed(false); } } catch { if (!gone) setFailed(true); }
    };
    void ask(); const t = setInterval(() => void ask(), 6000);
    return () => { gone = true; clearInterval(t); };
  }, []);
  return <p className={`online ${failed ? 'off' : ''}`} role="status">{failed ? 'Sin conexión con el servidor' : people === null ? <><Spinner /> Contando jugadores…</> : <><i aria-hidden="true" />{people === 1 ? '1 persona conectada' : `${people} personas conectadas`}</>}</p>;
}
