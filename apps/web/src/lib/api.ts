import { supabase } from './supabase';
import { getNativeToken, inNative } from './nativeToken';

// Empty = same origin: the Vite dev server proxies /api to the Express API (see vite.config.ts).
const BASE = ((import.meta.env.VITE_API_URL as string | undefined) || '').replace(/\/+$/, '') || '/api';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** GET from the TeamForge API (health, Agent Ops summary). */
export const apiGet = <T>(path: string) => api<T>(path, undefined, 'GET');

/** POST to the TeamForge API with the signed-in user's Supabase token. */
export async function api<T>(path: string, body: unknown = {}, method: 'GET' | 'POST' = 'POST'): Promise<T> {
  const token = inNative ? getNativeToken() : (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) throw new ApiError(401, 'Sign in first');

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: method === 'GET' ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, `Can't reach the TeamForge API at ${BASE}. Is it running?`);
  }
  const json = (await res.json().catch(() => null)) as { success: boolean; data?: T; error?: string } | null;
  if (!res.ok || !json?.success) throw new ApiError(res.status, json?.error ?? `Request failed (${res.status})`);
  return json.data as T;
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
