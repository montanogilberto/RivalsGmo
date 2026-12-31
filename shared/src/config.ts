/** Every number that shapes how the game feels. Both ends read them, so prediction and authority agree. */
export const TICK_RATE = 30;
export const DT = 1 / TICK_RATE;
export const ticks = (seconds: number): number => Math.round(seconds * TICK_RATE);

export const GAME_NAME = 'Quinto Asalto';

export const BODY = { radius: 0.36, stand: 1.8, crouch: 1.2, eyeStand: 1.62, eyeCrouch: 1.02, headRadius: 0.21, torsoRadius: 0.38, step: 0.55 } as const;

export const MOVE = {
  walk: 5.2, sprint: 7.6, crouch: 2.7, aim: 3.4,
  accel: 62, friction: 12, airAccel: 16,
  gravity: 21, jump: 7.6,
  /** A slide starts from a sprint and fades into a crouch. */
  slideSpeed: 10.4, slideTicks: ticks(0.6), slideCooldown: ticks(0.9), slideFriction: 1.6,
} as const;

export const MATCH = {
  roundsToWin: 5,
  loadoutTicks: ticks(12), countdownTicks: ticks(3), roundTicks: ticks(90), roundEndTicks: ticks(4), resultsTicks: ticks(25),
  /** If a round never ends in a win, the match still does. */
  maxRounds: 15,
} as const;

export const MAX_HP = 100;
/** What gives health back, as in Super GMO: the kit and the sphere. It comes back a while after someone takes it. */
export const KITS = {
  medkit: { name: 'Botiquín', heals: 40 },
  sphere: { name: 'Esfera de sanación', heals: 25 },
} as const;
export type KitKind = keyof typeof KITS;
export const KIT = { reach: 1.1, height: 1.2, respawnTicks: ticks(20) } as const;
export const TEAM_SIZES = [1, 2, 3, 4, 5] as const;
export type TeamSize = (typeof TEAM_SIZES)[number];
/** A game that uses bots never has fewer fighters than this, people and bots together. */
export const MIN_WITH_BOTS = 5;
export const allowsBots = (size: number): boolean => size * 2 >= MIN_WITH_BOTS;
export const BOT_SIZES: readonly TeamSize[] = TEAM_SIZES.filter(allowsBots);
/** The public game has one size, so that everybody who presses Play meets in the same one: from 1 person to every seat. */
export const PUBLIC_SIZE: TeamSize = 5;
export const isTeamSize = (v: unknown): v is TeamSize => TEAM_SIZES.includes(v as TeamSize);

export const LEVELS = ['facil', 'normal', 'dificil'] as const;
export type BotLevel = (typeof LEVELS)[number];
export const isBotLevel = (v: unknown): v is BotLevel => LEVELS.includes(v as BotLevel);

/** How far back in time the server looks when it judges a shot. */
export const LAG = { maxRewindTicks: 9, interpolationTicks: 3 } as const;

export const TEAMS = [
  { id: 'jade', name: 'Jade', color: 0x1fc8a5, css: '#2fe0bb' },
  { id: 'cempasuchil', name: 'Cempasúchil', color: 0xff9a1f, css: '#ffab3d' },
] as const;
