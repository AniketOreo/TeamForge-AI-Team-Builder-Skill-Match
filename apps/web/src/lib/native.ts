import { useEffect, useState } from 'react';
import { getNativeBoot, onNativeMessage, postToNative } from '@teamforge/shared/web-bridge';
import type { HapticKind, ThemeMode } from '@teamforge/shared';
import { inNative, setNativeToken } from './nativeToken';

export { inNative };

/** Events the rest of the app listens for (kept on window so screens stay decoupled from the bridge). */
export const VOICE_EVENT = 'tf:voice';
export const TEAM_JOINED_EVENT = 'tf:team-joined';

const setTheme = (mode: ThemeMode) => {
  document.documentElement.dataset.theme = mode;
};

export const haptic = (kind: HapticKind) => inNative && postToNative({ type: 'HAPTIC', kind });

/**
 * Wire the page to the native shell: take the token and theme it injected, follow AUTH / LOCK / THEME /
 * NAVIGATE / VOICE_RESULT messages, then tell the shell we are READY. No-op in a normal browser.
 */
export function useNativeBridge(navigate: (path: string) => void) {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    if (!inNative) return;
    const boot = getNativeBoot();
    if (boot?.theme) setTheme(boot.theme);
    setNativeToken(boot?.accessToken ?? null);

    const off = onNativeMessage((msg) => {
      switch (msg.type) {
        case 'AUTH':
          setNativeToken(msg.accessToken);
          break;
        case 'LOCK': // app locked (biometrics) or the view is closing: forget the token and the user's screens
        case 'SIGNED_OUT':
          setNativeToken(null);
          break;
        case 'UNLOCKED': // an AUTH message with the token follows
          break;
        case 'THEME':
          setTheme(msg.mode);
          break;
        case 'NAVIGATE':
          navigate(msg.path);
          break;
        case 'VOICE_RESULT':
          window.dispatchEvent(new CustomEvent(VOICE_EVENT, { detail: msg }));
          break;
        case 'TEAM_JOINED':
          window.dispatchEvent(new CustomEvent(TEAM_JOINED_EVENT, { detail: msg.teamId }));
          break;
        case 'NETWORK':
          setOnline(msg.online);
          break;
      }
    });
    postToNative({ type: 'READY' });
    return off;
  }, [navigate]);

  return { online };
}
