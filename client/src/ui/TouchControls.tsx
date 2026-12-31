import { useEffect, useRef, type PointerEvent } from 'react';
import type { Input } from '../game/Input';
import { useStore } from '../utils/store';
import { Stick } from './Stick';

/** Virtual sticks, to move and to look, and buttons; each finger is tracked separately. Dragging anywhere else also turns the view (see `Input`). */
export function TouchControls({ input, throws }: { input: Input; throws: number }) {
  const aiming = useStore(input.aiming); const crouching = useStore(input.crouching);
  // The buttons vanish under the fingers when the player falls: nothing may stay pressed.
  useEffect(() => () => input.release(), [input]);
  /** The finger that fires can also aim. */
  const finger = useRef<{ id: number; x: number; y: number } | null>(null);
  const tap = (act: () => void) => ({ onPointerDown: (e: PointerEvent) => { e.preventDefault(); act(); } });
  const hold = (key: 'fire' | 'jump' | 'reload') => {
    const end = () => input.let(key);
    return { onPointerDown: (e: PointerEvent) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); input.press(key); }, onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end };
  };
  const fire = hold('fire');
  return <div className="touch">
    <Stick className="stick" radius={52} onMove={(x, y, hard) => input.steer(x, -y, hard)} />
    <Stick className="look" radius={42} onMove={(x, y) => input.lookAround(x, y)} />
    <div className="pads">
      <button className="pad pad-pinata" disabled={!throws} {...tap(() => input.choose(3))}>Piñata</button>
      <button className="pad pad-reload" {...hold('reload')}>Recargar</button>
      <button className={`pad pad-aim ${aiming ? 'on' : ''}`} aria-pressed={aiming} {...tap(() => input.toggleAim())}>Mira</button>
      <button className={`pad pad-crouch ${crouching ? 'on' : ''}`} aria-pressed={crouching} {...tap(() => input.toggleCrouch())}>Agachar</button>
      <button className="pad pad-jump" {...hold('jump')}>Saltar</button>
      <button className="pad pad-fire" {...fire}
        onPointerDown={(e) => { fire.onPointerDown(e); finger.current ??= { id: e.pointerId, x: e.clientX, y: e.clientY }; }}
        onPointerMove={(e) => { const f = finger.current; if (f?.id !== e.pointerId) return; input.drag(e.clientX - f.x, e.clientY - f.y); f.x = e.clientX; f.y = e.clientY; }}
        onLostPointerCapture={() => { finger.current = null; fire.onLostPointerCapture(); }}>Disparar</button>
    </div>
  </div>;
}
