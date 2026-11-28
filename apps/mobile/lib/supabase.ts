import 'react-native-url-polyfill/auto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config, USE_MOCKS } from './config';
import { secureStorage } from './secure-storage';

/** null in mock mode */
export const supabase: SupabaseClient | null = USE_MOCKS
  ? null
  : createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: {
        storage: secureStorage,
        autoRefreshToken: false,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
