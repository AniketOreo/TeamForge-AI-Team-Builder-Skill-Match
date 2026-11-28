import { useEffect, useState, useSyncExternalStore } from 'react';
import { supabase } from './supabase';
import { inNative, nativeUserId, subscribeNativeToken } from './nativeToken';

type Who = { user: { id: string } };

/** undefined while loading, null when signed out. Inside the Expo shell it follows the app's token. */
export function useSession(): Who | null | undefined {
  const nativeId = useSyncExternalStore(subscribeNativeToken, nativeUserId);
  const [session, setSession] = useState<Who | null | undefined>(undefined);
  useEffect(() => {
    if (inNative) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  if (inNative) return nativeId ? { user: { id: nativeId } } : null;
  return session;
}
