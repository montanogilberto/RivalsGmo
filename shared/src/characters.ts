/** The body a person wears in the arena. Only looks: everyone moves and gets hit the same way (see BODY). Bots keep their animal masks. */
export const CHARACTERS = { gael: 'Gael', gilbertito: 'Gilbertito', trol: 'Trol', chaman: 'Chamán', robot: 'Robot' } as const;
export type CharacterId = keyof typeof CHARACTERS;
export const CHARACTER_IDS = Object.keys(CHARACTERS) as CharacterId[];
export const isCharacter = (v: unknown): v is CharacterId => typeof v === 'string' && Object.hasOwn(CHARACTERS, v);
/** Anything unknown becomes the first one. */
export const characterOf = (v: unknown): CharacterId => (isCharacter(v) ? v : CHARACTER_IDS[0]!);
