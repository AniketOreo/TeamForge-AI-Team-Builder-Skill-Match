import { isInNativeApp } from '@teamforge/shared/web-bridge';

/**
 * Inside the Expo shell the page only gets a short-lived access token (in memory, never stored).
 * The refresh token stays in the native app, which sends AUTH whenever it refreshes.
 */
export const inNative = isInNativeApp();

let token: string | null = null;
const listeners = new Set<() => void>();

export const getNativeToken = () => token;

export function setNativeToken(t: string | null) {
  if (t === token) return;
  token = t;
  listeners.forEach((l) => l());
}

export function subscribeNativeToken(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** The user id inside the token (the `sub` claim). Supabase still verifies the token on every request. */
export function nativeUserId(): string | null {
  if (!token) return null;
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return (JSON.parse(atob(part)) as { sub?: string }).sub ?? null;
  } catch {
    return null;
  }
}
