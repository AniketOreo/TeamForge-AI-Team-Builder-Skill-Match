import Constants from 'expo-constants';

// Expo inlines EXPO_PUBLIC_* only when accessed as process.env.EXPO_PUBLIC_X (static), so keep these literal.
export const config = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '',
  webUrl: (process.env.EXPO_PUBLIC_WEB_URL?.trim() ?? '').replace(/\/+$/, ''),
  forceMocks: process.env.EXPO_PUBLIC_USE_MOCKS?.trim() === 'true',
  appVersion: Constants.expoConfig?.version ?? '0.0.0',
  easProjectId:
    (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId || undefined,
};

/** Mock mode: no Supabase configured, or explicitly forced. The UI works fully on demo data. */
export const USE_MOCKS = config.forceMocks || !config.supabaseUrl || !config.supabaseAnonKey;
