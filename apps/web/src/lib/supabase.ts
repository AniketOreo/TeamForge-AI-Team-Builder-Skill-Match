import { createClient } from '@supabase/supabase-js';
import { getNativeToken, inNative } from './nativeToken';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
if (!url || !key) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy .env.example to .env.');
}

// Only the public (anon / publishable) key lives in the web app. RLS decides what each user can read.
// Inside the Expo shell, every request uses the access token the app handed over, and supabase.auth is
// not used at all: the native app owns sign-in, refresh and lock.
export const supabase = inNative
  ? createClient(url, key, { accessToken: async () => getNativeToken() })
  : createClient(url, key);
