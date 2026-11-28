/**
 * Server-side helper (backend / Next.js API routes): send an Expo push.
 * Tokens come from users.push_token (saved by the mobile app after login).
 *
 *   await sendPush([token], { title: 'New team invite', body: 'Aniket invited you to Ledgerly',
 *                             data: { kind: 'invite', path: '/concierge' } });
 */
import type { PushData } from '../api';

export interface PushMessage {
  title: string;
  body: string;
  data: PushData;
}

export async function sendPush(tokens: string[], msg: PushMessage) {
  const valid = tokens.filter((t) => t && t.startsWith('ExponentPushToken'));
  if (valid.length === 0) return { sent: 0 };
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(
      valid.map((to) => ({ to, title: msg.title, body: msg.body, data: msg.data, sound: 'default', channelId: 'default' })),
    ),
  });
  if (!res.ok) throw new Error(`Expo push failed: ${res.status} ${await res.text()}`);
  return { sent: valid.length, result: await res.json() };
}
