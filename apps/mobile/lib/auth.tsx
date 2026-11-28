import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import * as SecureStore from 'expo-secure-store';
import { USE_MOCKS } from './config';
import { supabase } from './supabase';
import { isBiometricUnlockEnabled } from './biometrics';

/**
 * Auth state machine:
 *   loading -> signedOut            (no stored session)
 *   loading -> locked -> signedIn   (stored session + biometric unlock enabled)
 *   loading -> signedIn             (stored session, biometrics off)
 */
export type AuthStatus = 'loading' | 'signedOut' | 'locked' | 'signedIn';

export interface AuthSession {
  userId: string;
  email: string;
  accessToken: string;
  refreshToken: string;
}

interface AuthCtx {
  status: AuthStatus;
  session: AuthSession | null;
  sendCode: (email: string) => Promise<void>;
  verifyCode: (email: string, code: string) => Promise<void>;
  unlock: () => void;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);
const MOCK_KEY = 'tf.mockSession';

const toAuthSession = (s: Session): AuthSession => ({
  userId: s.user.id,
  email: s.user.email ?? '',
  accessToken: s.access_token,
  refreshToken: s.refresh_token,
});

const mockSession = (email: string): AuthSession => ({
  userId: 'me',
  email,
  accessToken: 'mock-access-token',
  refreshToken: 'mock-refresh-token',
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [session, setSession] = useState<AuthSession | null>(null);

  // Restore session on launch
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let restored: AuthSession | null = null;
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        restored = data.session ? toAuthSession(data.session) : null;
      } else {
        const email = await SecureStore.getItemAsync(MOCK_KEY);
        restored = email ? mockSession(email) : null;
      }
      if (cancelled) return;
      setSession(restored);
      if (!restored) setStatus('signedOut');
      else setStatus((await isBiometricUnlockEnabled()) ? 'locked' : 'signedIn');
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep tokens fresh (refreshes are pushed to the WebView by AppWebView)
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s ? toAuthSession(s) : null);
      if (!s) setStatus('signedOut');
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const sendCode = useCallback(async (email: string) => {
    if (!supabase) return; // mock: any code works
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    if (error) throw error;
  }, []);

  const verifyCode = useCallback(async (email: string, code: string) => {
    if (!supabase) {
      await SecureStore.setItemAsync(MOCK_KEY, email);
      setSession(mockSession(email));
      setStatus('signedIn');
      return;
    }
    const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
    if (error) throw error;
    if (data.session) {
      setSession(toAuthSession(data.session));
      setStatus('signedIn');
    }
  }, []);

  const unlock = useCallback(() => setStatus('signedIn'), []);

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
    else await SecureStore.deleteItemAsync(MOCK_KEY);
    setSession(null);
    setStatus('signedOut');
  }, []);

  const value = useMemo(
    () => ({ status, session, sendCode, verifyCode, unlock, signOut }),
    [status, session, sendCode, verifyCode, unlock, signOut],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}

export const isMockAuth = USE_MOCKS;
