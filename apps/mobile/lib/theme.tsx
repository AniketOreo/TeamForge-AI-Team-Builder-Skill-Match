import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import type { ThemeMode } from '@teamforge/shared';

const palettes = {
  light: {
    bg: '#F5F7FA',
    surface: '#FFFFFF',
    surfaceAlt: '#F1F5F9',
    border: '#E2E8F0',
    borderStrong: '#CBD5E1',
    text: '#0F172A',
    textMuted: '#475569',
    textFaint: '#64748B',
    primary: '#1D4ED8',
    primaryText: '#FFFFFF',
    primarySoft: '#EFF6FF',
    primarySoftText: '#1E40AF',
    success: '#15803D',
    successSoft: '#DCFCE7',
    successSoftText: '#166534',
    warningSoft: '#FEF3C7',
    warningText: '#854D0E',
    danger: '#B42318',
    slotOff: '#E2E8F0',
  },
  dark: {
    bg: '#0B1220',
    surface: '#111A2E',
    surfaceAlt: '#16213A',
    border: '#1E293B',
    borderStrong: '#334155',
    text: '#F1F5F9',
    textMuted: '#CBD5E1',
    textFaint: '#94A3B8',
    primary: '#3B82F6',
    primaryText: '#FFFFFF',
    primarySoft: '#172554',
    primarySoftText: '#BFDBFE',
    success: '#22C55E',
    successSoft: '#052E1A',
    successSoftText: '#86EFAC',
    warningSoft: '#3A2A06',
    warningText: '#FDE68A',
    danger: '#F87171',
    slotOff: '#1E293B',
  },
} as const;

export type Colors = { [K in keyof (typeof palettes)['light']]: string };
export type ThemePreference = ThemeMode | 'system';

export const radius = { sm: 8, md: 10, lg: 12, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 } as const;
export const font = {
  title: { fontSize: 26, fontWeight: '700' as const, letterSpacing: -0.3 },
  heading: { fontSize: 17, fontWeight: '600' as const },
  body: { fontSize: 15 },
  small: { fontSize: 13 },
  caption: { fontSize: 12 },
};

interface ThemeCtx {
  mode: ThemeMode;
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
  colors: Colors;
}

const Ctx = createContext<ThemeCtx | null>(null);
const KEY = 'tf.themePreference';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [preference, setPref] = useState<ThemePreference>('system');

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => {
      if (v === 'light' || v === 'dark' || v === 'system') setPref(v);
    });
  }, []);

  const value = useMemo<ThemeCtx>(() => {
    const mode: ThemeMode = preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
    return {
      mode,
      preference,
      colors: palettes[mode],
      setPreference: (p) => {
        setPref(p);
        AsyncStorage.setItem(KEY, p).catch(() => {});
      },
    };
  }, [preference, system]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTheme must be used inside ThemeProvider');
  return v;
}
