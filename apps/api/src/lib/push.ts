import { Expo } from 'expo-server-sdk';
import { env } from '../env.js';
import { admin } from './supabase.js';

const expo = new Expo({ accessToken: env.EXPO_ACCESS_TOKEN });

/** Best effort: a failed push never fails the action that triggered it. */
export async function sendPush(userId: string, title: string, body: string, data: Record<string, unknown> = {}) {
  try {
    const { data: row } = await admin.from('push_tokens').select('token').eq('user_id', userId).maybeSingle();
    const token: string | undefined = row?.token;
    if (!token || !Expo.isExpoPushToken(token)) return;
    await expo.sendPushNotificationsAsync([{ to: token, title, body, data, sound: 'default' }]);
  } catch (error) {
    console.warn('[push] failed for', userId, error);
  }
}
