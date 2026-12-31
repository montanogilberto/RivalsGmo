import { GAME_NAME } from '@asalto/shared';

const HASH = /^#sala=([A-Z0-9]{6})$/i;
/** The code goes after the '#', so it never reaches a server log. Nothing about the player is included. */
export const inviteLink = (code: string, page: string): string => { const u = new URL(page); u.search = ''; u.hash = `sala=${code}`; return u.href; };
export const invitedTo = (hash: string): string => HASH.exec(hash)?.[1]?.toUpperCase() ?? '';
export const inviteMessage = (code: string, link: string): string => `Te reto a una partida de ${GAME_NAME}.\n\nEntra desde una computadora:\n${link}\n\nCódigo de la sala: ${code}`;
export const whatsappUrl = (message: string): string => `https://wa.me/?text=${encodeURIComponent(message)}`;
/** '?&body=' is the one form both iOS/macOS and Android understand. */
export const smsUrl = (message: string): string => `sms:?&body=${encodeURIComponent(message)}`;
/** The game needs a keyboard and a mouse: a phone would only take up a seat. */
export const canPlay = (): boolean => window.matchMedia('(any-pointer: fine)').matches;

/** Copy and share work the same way as SmartLoans' "Invitar" page (InviteLogic.ts), without Capacitor. */
export async function copyText(value: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(value); return true; } catch { /* no permission, or a page without https: the old way */ }
  const area = document.createElement('textarea'); area.value = value; area.readOnly = true; area.className = 'copy-buffer';
  document.body.appendChild(area); area.select(); const ok = document.execCommand('copy'); area.remove(); return ok;
}
export const canShare = (): boolean => typeof navigator.share === 'function';
/** False when it could not be shared. Closing the share sheet is not a failure. */
export async function shareInvite(message: string): Promise<boolean> {
  try { await navigator.share({ title: `Te invito a ${GAME_NAME}`, text: message }); return true; } catch (e) { return (e as Error)?.name === 'AbortError'; }
}
