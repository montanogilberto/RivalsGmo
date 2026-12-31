/** The animals of the bots, beside their name. People show the face of their character. */
export const AVATARS = {
  ajolote: 'Ajolote', jaguar: 'Jaguar', quetzal: 'Quetzal', coyote: 'Coyote', tlacuache: 'Tlacuache', tejon: 'Tejón', zopilote: 'Zopilote', conejo: 'Conejo',
} as const;
export type AvatarId = keyof typeof AVATARS;
export const AVATAR_IDS = Object.keys(AVATARS) as AvatarId[];
export const isAvatar = (v: unknown): v is AvatarId => typeof v === 'string' && Object.hasOwn(AVATARS, v);
/** Anything unknown becomes the first one. */
export const avatarOf = (v: unknown): AvatarId => (isAvatar(v) ? v : AVATAR_IDS[0]!);
