import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import type { PushData } from '@teamforge/shared';
import { api } from './api';
import { config } from './config';

// Expo Go on Android has no remote push since SDK 53: everything below degrades quietly there.
const isExpoGo = Constants.executionEnvironment === 'storeClient';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/** Ask permission, get the Expo push token and save it to users.push_token. */
export async function registerForPush(): Promise<string | null> {
  try {
    if (!Device.isDevice || (isExpoGo && Platform.OS === 'android')) return null;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Team invites',
        importance: Notifications.AndroidImportance.HIGH,
        lightColor: '#1D4ED8',
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return null;

    const { data: token } = await Notifications.getExpoPushTokenAsync(
      config.easProjectId ? { projectId: config.easProjectId } : undefined,
    );
    await api.savePushToken(token);
    return token;
  } catch (e) {
    console.warn('[push] registration skipped:', e);
    return null;
  }
}

/** Where a tapped notification should take the user. */
export function routeForPush(data: Partial<PushData> | undefined) {
  if (!data) return;
  if (data.screen === 'team') router.push('/(tabs)/team');
  else if (data.screen === 'profile') router.push('/(tabs)/profile');
  else if (data.path) {
    const tab = data.path.startsWith('/concierge') ? '/(tabs)/concierge' : '/(tabs)';
    router.push({ pathname: tab, params: { path: data.path } });
  }
}

/** Call once from the root layout. Returns a cleanup function. */
export function listenForPushTaps(): () => void {
  const sub = Notifications.addNotificationResponseReceivedListener((res) =>
    routeForPush(res.notification.request.content.data as Partial<PushData>),
  );
  // App opened from a killed state by tapping a notification
  Notifications.getLastNotificationResponseAsync()
    .then((res) => res && routeForPush(res.notification.request.content.data as Partial<PushData>))
    .catch(() => {});
  return () => sub.remove();
}
