import { createClient } from '@supabase/supabase-js';
import { env } from '../env.js';

const noSession = { persistSession: false, autoRefreshToken: false };

/** Service role: bypasses RLS. Use only after checking who is asking. */
export const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: noSession });

/** Acts as the signed-in user, so RLS applies to every query. */
export function userClient(accessToken: string) {
  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: noSession,
  });
}

export type Db = ReturnType<typeof userClient>;

/** Throws on a Supabase error (or no data) so route handlers stay short. */
export function must<T>(result: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  if (result.data == null) throw new Error(`${what}: no data returned`);
  return result.data;
}

/** For writes that return no rows: throws only on error. */
export function check(result: { error: { message: string } | null }, what: string): void {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
}
