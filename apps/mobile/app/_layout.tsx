import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/lib/auth';
import { CacheProvider } from '@/lib/cache';
import { listenForPushTaps, registerForPush } from '@/lib/notifications';
import { ThemeProvider, useTheme } from '@/lib/theme';

/** Sends the user to the right place for their auth state. */
function AuthGate() {
  const { status } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const { mode, colors } = useTheme();

  useEffect(() => {
    if (status === 'loading') return;
    const first = segments[0] as string | undefined;
    const inAuth = first === 'login' || first === 'unlock';
    const isJoinLink = first === 'join';
    if (status === 'signedOut' && !inAuth) router.replace('/login');
    else if (status === 'locked' && first !== 'unlock') router.replace('/unlock');
    else if (status === 'signedIn' && (inAuth || first === undefined) && !isJoinLink) router.replace('/(tabs)');
  }, [status, segments, router]);

  // Push: register once signed in, and route notification taps
  useEffect(() => {
    if (status !== 'signedIn') return;
    registerForPush();
    return listenForPushTaps();
  }, [status]);

  return (
    <>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="unlock" options={{ animation: 'fade' }} />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="qr-scan" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="join" options={{ presentation: 'modal' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <CacheProvider>
          <AuthProvider>
            <AuthGate />
          </AuthProvider>
        </CacheProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
