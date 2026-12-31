import { schema, t, type SchemaType } from '@colyseus/schema';
import { AVATAR_IDS } from './avatars.ts';
import { MAX_HP } from './config.ts';

/** The match as a state machine. Only the server moves it. */
export type Phase = 'waiting' | 'loadout' | 'countdown' | 'active' | 'roundEnd' | 'results';

export const Fighter = schema({
  name: t.string(), avatar: t.string().default(AVATAR_IDS[0]!), /** Empty = the animal mask of the bots. */ character: t.string().default(''), team: t.uint8(), bot: t.boolean().default(false), host: t.boolean().default(false), connected: t.boolean().default(true), ready: t.boolean().default(false),
  hp: t.uint8().default(MAX_HP), alive: t.boolean().default(true),
  kills: t.uint16().default(0), deaths: t.uint16().default(0), assists: t.uint16().default(0), damage: t.uint32().default(0),
  /** Last input the server has applied: everything after it is still a prediction. */
  seq: t.uint32().default(0),
  x: t.float32().default(0), y: t.float32().default(0), z: t.float32().default(0), vx: t.float32().default(0), vy: t.float32().default(0), vz: t.float32().default(0),
  yaw: t.float32().default(0), pitch: t.float32().default(0),
  crouch: t.boolean().default(false), grounded: t.boolean().default(true), aiming: t.boolean().default(false), slide: t.uint8().default(0), slideWait: t.uint8().default(0),
  primary: t.string().default('cenzontle'), secondary: t.string().default('colibri'), slot: t.uint8().default(0),
  ammo0: t.uint8().default(0), ammo1: t.uint8().default(0), spare0: t.uint8().default(0), spare1: t.uint8().default(0), throws: t.uint8().default(0),
  cooldown: t.uint8().default(0), reload: t.uint8().default(0), trigger: t.boolean().default(false), shots: t.uint32().default(0),
}, 'Fighter');
export type Fighter = SchemaType<typeof Fighter>;

export const Pinata = schema({ x: t.float32(), y: t.float32(), z: t.float32(), team: t.uint8() }, 'Pinata');
export type Pinata = SchemaType<typeof Pinata>;

export const DuelState = schema({
  phase: t.string().default('waiting'), map: t.string().default('astillero'), size: t.uint8().default(1), code: t.string().default(''),
  tick: t.uint32().default(0),
  /** Tick at which this phase ends; 0 = it does not. */
  until: t.uint32().default(0),
  round: t.uint8().default(0), score0: t.uint8().default(0), score1: t.uint8().default(0),
  /** Team that won the last round or, in the results, the match; -1 = a draw. */
  winner: t.int8().default(-1),
  fighters: t.map(Fighter), pinatas: t.map(Pinata),
  /** Bit i = kit i of the map is there to be taken. */
  kits: t.uint8().default(0),
  /** JoinKind: a private room keeps its code and outlives its matches. */
  kind: t.string().default('quick'),
}, 'DuelState');
export type DuelState = SchemaType<typeof DuelState>;

/** Things that happen once. They travel beside the state, never inside it. */
export type Fx =
  | { e: 'shot'; by: string; w: string; /** Where each pellet ended: x, y, z, and 1 if it hit someone. */ to: number[] }
  | { e: 'hit'; by: string; on: string; amount: number; head: boolean; from: [number, number, number] }
  | { e: 'kill'; by: string; on: string; w: string; head: boolean; assist?: string }
  | { e: 'boom'; at: [number, number, number] }
  | { e: 'heal'; by: string; /** Which kit of the map. */ kit: number; amount: number }
  | { e: 'reload' | 'throw'; by: string };

export type JoinKind = 'quick' | 'private' | 'bots';
export interface JoinOptions { kind: JoinKind; name: string; character?: string; size: number; level?: string; map?: string; primary?: string; secondary?: string; /** Opens a private room under a code it already had. */ code?: string }

/** Without letters that look like each other. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE = new RegExp(`^[${CODE_ALPHABET}]{6}$`);
export const isRoomCode = (v: unknown): v is string => typeof v === 'string' && CODE.test(v);
/** What the server answers when someone else has just opened that room: it is there to be joined. */
export const CODE_IN_USE = 4410;
