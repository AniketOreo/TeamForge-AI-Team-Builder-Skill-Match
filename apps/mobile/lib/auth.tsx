import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { USE_MOCKS } from './config';
import { supabase } from './supabase';
import { authenticate, isBiometricUnlockEnabled, setBiometricUnlockEnabled } from './biometrics';
import { beginTrust, demoPolicy, remainingTrust, standardPolicy } from './trust-policy';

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
}

interface AuthCtx {
  status: AuthStatus;
  session: AuthSession | null;
  sendCode: (email: string) => Promise<void>;
  verifyCode: (email: string, code: string, useBiometrics: boolean) => Promise<void>;
  unlock: () => Promise<boolean>;
  canUnlockWithBiometrics: boolean;
  configureBiometrics: (enabled: boolean) => Promise<void>;
  markActivity: () => void;
  warningSeconds: number | null;
  foreground: boolean;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);
const MOCK_KEY = 'tf.mockSession';
const policy = process.env.EXPO_PUBLIC_DEMO_FAST === 'true' ? demoPolicy : standardPolicy;

const toAuthSession = (s: Session): AuthSession => ({
  userId: s.user.id,
  email: s.user.email ?? '',
  accessToken: s.access_token,
});

const mockSession = (email: string): AuthSession => ({
  userId: `mock:${email.toLowerCase()}`,
  email,
  accessToken: 'mock-access-token',
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [savedSession, setSession] = useState<AuthSession | null>(null);
  const [canUnlockWithBiometrics, setCanUnlock] = useState(false);
  const [warningSeconds, setWarning] = useState<number | null>(null);
  const active = useRef(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  const [foreground, setForeground] = useState(active.current);
  const trust = useRef<ReturnType<typeof beginTrust> | null>(null);
  const prompting = useRef(false);

  const openTrust = useCallback(() => {
    trust.current = beginTrust(Date.now());
    if (!active.current) trust.current.backgrounded = Date.now();
    setWarning(null);
    setStatus('signedIn');
  }, []);

  const checkTrust = useCallback((activity = false) => {
    if (!trust.current) return false;
    const now = Date.now();
    let remaining = remainingTrust(trust.current, now, policy);
    if (!remaining) {
      trust.current = null;
      void supabase?.auth.stopAutoRefresh();
      setWarning(null);
      setStatus('locked');
      return false;
    }
    trust.current.observed = now;
    if (activity && active.current) {
      trust.current.activity = now;
      remaining = remainingTrust(trust.current, now, policy);
    }
    setWarning(remaining <= policy.warning ? Math.ceil(remaining / 1000) : null);
    return true;
  }, []);

  const markActivity = useCallback(() => { checkTrust(true); }, [checkTrust]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      active.current = next === 'active';
      setForeground(active.current);
      if (!trust.current) return;
      if (!active.current) {
        trust.current.backgrounded ??= Date.now();
      } else if (checkTrust() && trust.current) {
        trust.current.backgrounded = null;
      }
    });
    const timer = setInterval(() => checkTrust(), 250);
    return () => { sub.remove(); clearInterval(timer); };
  }, [checkTrust]);

  useEffect(() => {
    const auth = supabase?.auth;
    if (status === 'signedIn' && foreground) void auth?.startAutoRefresh();
    else void auth?.stopAutoRefresh();
    return () => { void auth?.stopAutoRefresh(); };
  }, [status, foreground]);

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
      const enabled = restored ? await isBiometricUnlockEnabled(restored.userId) : false;
      if (cancelled) return;
      setSession(restored);
      setCanUnlock(enabled);
      if (!restored) setStatus('signedOut');
      else if (enabled) setStatus('locked');
      else openTrust();
    })().catch(() => { if (!cancelled) setStatus('signedOut'); });
    return () => {
      cancelled = true;
    };
  }, [openTrust]);

  // Keep tokens fresh (refreshes are pushed to the WebView by AppWebView)
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'INITIAL_SESSION') return;
      setSession(s ? toAuthSession(s) : null);
      if (!s) {
        trust.current = null;
        setStatus('signedOut');
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const sendCode = useCallback(async (email: string) => {
    if (!supabase) return; // mock: any code works
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    if (error) throw error;
  }, []);

  const verifyCode = useCallback(async (email: string, code: string, useBiometrics: boolean) => {
    let verified = mockSession(email);
    if (supabase) {
      const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
      if (error || !data.session) throw error ?? new Error('The code did not create a session.');
      verified = toAuthSession(data.session);
    } else {
      await SecureStore.setItemAsync(MOCK_KEY, email);
    }
    const enabled = useBiometrics && await authenticate('Enable biometric unlock').catch(() => false);
    await setBiometricUnlockEnabled(verified.userId, enabled);
    setCanUnlock(enabled);
    setSession(verified);
    openTrust();
  }, [openTrust]);

  const unlock = useCallback(async () => {
    if (!savedSession || !active.current || prompting.current) return false;
    prompting.current = true;
    try {
      if (!await isBiometricUnlockEnabled(savedSession.userId)) return false;
      if (!await authenticate('Unlock TeamForge') || !active.current) return false;
      await setBiometricUnlockEnabled(savedSession.userId, true);
      if (!active.current) return false;
      openTrust();
      return true;
    } catch {
      return false;
    } finally {
      prompting.current = false;
    }
  }, [openTrust, savedSession]);

  const signOut = useCallback(async () => {
    if (supabase) {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
    }
    else await SecureStore.deleteItemAsync(MOCK_KEY);
    trust.current = null;
    setSession(null);
    setStatus('signedOut');
  }, []);

  const configureBiometrics = useCallback(async (enabled: boolean) => {
    const window = trust.current;
    if (!savedSession || !window || !checkTrust() || prompting.current) return;
    prompting.current = true;
    try {
      if (enabled && !await authenticate('Confirm biometric unlock')) return;
      if (!active.current || trust.current !== window || !checkTrust()) return;
      await setBiometricUnlockEnabled(savedSession.userId, enabled);
      setCanUnlock(enabled);
    } finally {
      prompting.current = false;
    }
  }, [checkTrust, savedSession]);

  const value = useMemo(
    () => ({ status, session: status === 'signedIn' ? savedSession : null, sendCode, verifyCode,
      unlock, signOut, canUnlockWithBiometrics, configureBiometrics, markActivity, warningSeconds, foreground }),
    [status, savedSession, sendCode, verifyCode, unlock, signOut, canUnlockWithBiometrics, configureBiometrics,
      markActivity, warningSeconds, foreground],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}

export const isMockAuth = USE_MOCKS;
