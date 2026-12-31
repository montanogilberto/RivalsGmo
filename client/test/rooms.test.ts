import { expect, it } from 'vitest';
import { isRoomCode } from '@asalto/shared';
import { forget, knownRoom, readRooms, remember, renew, rooms } from '../src/utils/rooms';

it('this device keeps its own room, and damaged data only starts a new one', () => {
  const kept = { own: { code: 'AB23CD', size: 5 }, last: { code: 'XY45ZW', size: 2 } };
  expect(readRooms(JSON.stringify(kept))).toEqual(kept);
  for (const bad of [null, '', '{', 'null', '[]', '{"own":{"code":"<x>"},"last":{"code":"ab23cd"}}']) { const r = readRooms(bad); expect(isRoomCode(r.own.code)).toBe(true); expect(r.last).toBeNull(); }
});
it('remembers a room it entered until it is told to forget it', () => {
  const { code } = rooms.get().own;
  remember('XY45ZW', 2); expect(rooms.get().last).toEqual({ code: 'XY45ZW', size: 2 }); expect(rooms.get().own.code).toBe(code); expect(knownRoom('XY45ZW')?.size).toBe(2); expect(knownRoom('QQQQQQ')).toBeNull();
  forget(); expect(knownRoom('XY45ZW')).toBeNull();
  remember(code, 4); expect(rooms.get().own.size).toBe(4); renew(); expect(knownRoom(code)).toBeNull(); expect(rooms.get().last).toBeNull();
});
