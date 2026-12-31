import type { ReactNode } from 'react';
import { avatarOf, isCharacter, type AvatarId, type CharacterId } from '@asalto/shared';
import chaman from '../assets/characters/chaman.png';
import gael from '../assets/characters/gael.png';
import gilbertito from '../assets/characters/gilbertito.png';
import robot from '../assets/characters/robot.png';
import trol from '../assets/characters/trol.png';
import type { FighterView } from '../net/Session';

export const FACES: Readonly<Record<CharacterId, string>> = { gael, gilbertito, trol, chaman, robot };

const INK = '#1b1524';
const eyes = (y: number, gap: number, r = 2.4, color = INK) => <><circle cx={24 - gap} cy={y} r={r} fill={color} /><circle cx={24 + gap} cy={y} r={r} fill={color} /></>;

/** The animals of the bots, drawn on a 48 x 48 square: flat shapes that still read at 24 pixels. */
const ART: Readonly<Record<AvatarId, { back: string; art: ReactNode }>> = {
  ajolote: { back: '#2b6f8f', art: <>
    <g stroke="#e8447f" strokeWidth="4" strokeLinecap="round"><path d="M12 20L4 13M11 26H2M12 32l-8 6M36 20l8-7M37 26h9M36 32l8 6" /></g>
    <ellipse cx="24" cy="27" rx="16" ry="13" fill="#ffb3cb" />{eyes(25, 9)}<path d="M17 31q7 5 14 0" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" /></> },
  jaguar: { back: '#2f6b45', art: <>
    <circle cx="11" cy="13" r="6" fill="#d98a1e" /><circle cx="37" cy="13" r="6" fill="#d98a1e" /><circle cx="24" cy="26" r="17" fill="#f6b13c" />
    <g fill={INK}><circle cx="24" cy="13" r="2" /><circle cx="17" cy="15" r="2" /><circle cx="31" cy="15" r="2" /><circle cx="10.5" cy="28" r="1.8" /><circle cx="37.5" cy="28" r="1.8" /><circle cx="13" cy="34" r="1.8" /><circle cx="35" cy="34" r="1.8" /></g>
    <ellipse cx="24" cy="34" rx="9" ry="7" fill="#fff0d2" />{eyes(24, 7)}<path d="M20 30h8l-4 4z" fill={INK} /><path d="M24 34v3" stroke={INK} strokeWidth="2" strokeLinecap="round" /></> },
  quetzal: { back: '#8c2f45', art: <>
    <path d="M24 2l4 8 7-4-1 9H14l-1-9 7 4z" fill="#19b184" /><circle cx="24" cy="25" r="15" fill="#27d19b" /><path d="M10 31a15 15 0 0 0 28 0q-14 8-28 0z" fill="#e5383b" />
    {eyes(23, 7.5, 4, '#fff')}{eyes(23, 7.5)}<path d="M19 27h10l-5 9z" fill="#ffc93d" /></> },
  coyote: { back: '#5a4a9c', art: <>
    <path d="M8 3l12 12H8zM40 3L28 15h12z" fill="#a8703d" /><path d="M7 14q17-8 34 0-1 15-17 30Q8 29 7 14z" fill="#d39a5f" /><path d="M7 20q11 2 17 12 6-10 17-12-3 12-17 24Q10 32 7 20z" fill="#f8e6cb" />
    {eyes(21, 7.5)}<ellipse cx="24" cy="39" rx="4" ry="3" fill={INK} /></> },
  tlacuache: { back: '#b5663a', art: <>
    <circle cx="10" cy="13" r="7.5" fill="#3b3342" /><circle cx="38" cy="13" r="7.5" fill="#3b3342" /><circle cx="10" cy="13" r="3.5" fill="#f29cb4" /><circle cx="38" cy="13" r="3.5" fill="#f29cb4" />
    <path d="M8 21q16-20 32 0-3 14-16 23Q11 35 8 21z" fill="#f4eff0" /><ellipse cx="16.5" cy="22" rx="5" ry="6" fill="#8b8193" /><ellipse cx="31.5" cy="22" rx="5" ry="6" fill="#8b8193" />{eyes(22, 7.5)}<circle cx="24" cy="41" r="3.5" fill="#f0708f" /></> },
  tejon: { back: '#c79a2b', art: <>
    <circle cx="10" cy="15" r="5" fill="#4a3a3a" /><circle cx="38" cy="15" r="5" fill="#4a3a3a" /><path d="M7 23Q9 7 24 7t17 16q-2 15-17 20Q9 38 7 23z" fill="#fbf3e6" />
    <path d="M13 11q6-3 8 0l-1 24-5 3Q5 28 9 17zM35 11q-6-3-8 0l1 24 5 3q10-10 6-21z" fill="#4a3a3a" />{eyes(23, 8, 3, '#fff')}{eyes(23, 8, 1.8)}<ellipse cx="24" cy="38" rx="4.5" ry="3.5" fill={INK} /></> },
  zopilote: { back: '#6fa3c7', art: <>
    <path d="M3 48q2-17 21-17t21 17z" fill="#2a2433" /><ellipse cx="24" cy="36" rx="15" ry="5" fill="#f1ece4" /><ellipse cx="24" cy="21" rx="12" ry="14" fill="#d9485a" /><path d="M15 11q9-7 18 0" fill="none" stroke="#a92f45" strokeWidth="3" strokeLinecap="round" />
    {eyes(19, 6, 3.6, '#fff')}{eyes(19, 6, 2)}<path d="M18 24q6-4 12 0 0 8-6 13-1-4-3-6-3-3-3-7z" fill="#ffe2a8" /></> },
  conejo: { back: '#a8477e', art: <>
    <g fill="#f3ece6"><ellipse cx="16" cy="13" rx="5.5" ry="12" /><ellipse cx="32" cy="13" rx="5.5" ry="12" /></g><g fill="#f7a3b8"><ellipse cx="16" cy="13" rx="2.5" ry="8" /><ellipse cx="32" cy="13" rx="2.5" ry="8" /></g>
    <circle cx="24" cy="31" r="14" fill="#f3ece6" />{eyes(28, 6.5)}<path d="M21 32h6l-3 3z" fill="#e8597f" /><path d="M21.500 37h5v5h-5z" fill="#fff" stroke={INK} strokeWidth="1.2" /></> },
};

/** Decorative: the name always goes beside it, or in a title. People show the face of their character; bots, their animal. */
export function Avatar({ of }: { of: Pick<FighterView, 'character' | 'avatar'> }) {
  if (isCharacter(of.character)) return <svg className="avatar" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" fill="#4a3f5c" /><image href={FACES[of.character]} x="-12" y="-3" width="72" height="72" /></svg>;
  const { back, art } = ART[avatarOf(of.avatar)];
  return <svg className="avatar" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" fill={back} />{art}</svg>;
}
