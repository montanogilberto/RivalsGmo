import { expect, it } from 'vitest';
import { inviteLink, inviteMessage, invitedTo, reachable, smsUrl, wantsToInvite, whatsappUrl } from '../src/utils/invite';

it('an invitation carries its room code and nothing else from the page', () => {
  const link = inviteLink('AB23CD', 'https://juego.test/?x=1#otro');
  expect(link).toBe('https://juego.test/#sala=AB23CD');
  expect(invitedTo(new URL(link).hash)).toBe('AB23CD');
  expect(invitedTo('#sala=ab23cd&mg=abc.DEF-1_2')).toBe('AB23CD');
  for (const h of ['', '#mg=abc', '#sala=AB23CDE&mg=abc', '#sala=', '#sala=AB23C', '#sala=AB23CDE', '#sala=../../x']) expect(invitedTo(h)).toBe('');
  for (const h of ['#invitar', '#invitar&mg=abc.DEF-1_2']) { expect(wantsToInvite(h)).toBe(true); expect(invitedTo(h)).toBe(''); }
  for (const h of ['', '#invitarme', '#sala=AB23CD', '#mg=invitar']) expect(wantsToInvite(h)).toBe(false);
  const message = inviteMessage('AB23CD', link);
  expect(new URL(whatsappUrl(message)).searchParams.get('text')).toBe(message);
  expect(message).toContain(link);
  expect(decodeURIComponent(smsUrl(message).split('body=')[1]!)).toBe(message);
});

it('an invitation made on localhost points to the local network', () => {
  expect(reachable('http://localhost:5180/', '192.168.1.5')).toBe('http://192.168.1.5:5180/');
  expect(reachable('http://localhost:5180/', '')).toBe('http://localhost:5180/');
  expect(reachable('https://juego.test/', '192.168.1.5')).toBe('https://juego.test/');
});
