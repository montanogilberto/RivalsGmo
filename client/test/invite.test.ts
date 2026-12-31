import { expect, it } from 'vitest';
import { inviteLink, inviteMessage, invitedTo, smsUrl, whatsappUrl } from '../src/utils/invite';

it('an invitation carries its room code and nothing else from the page', () => {
  const link = inviteLink('AB23CD', 'https://juego.test/?x=1#otro');
  expect(link).toBe('https://juego.test/#sala=AB23CD');
  expect(invitedTo(new URL(link).hash)).toBe('AB23CD');
  for (const h of ['', '#sala=', '#sala=AB23C', '#sala=AB23CDE', '#sala=../../x']) expect(invitedTo(h)).toBe('');
  const message = inviteMessage('AB23CD', link);
  expect(new URL(whatsappUrl(message)).searchParams.get('text')).toBe(message);
  expect(message).toContain(link);
  expect(decodeURIComponent(smsUrl(message).split('body=')[1]!)).toBe(message);
});
