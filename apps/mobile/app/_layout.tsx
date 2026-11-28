import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/lib/auth';
import { CacheProvider } from '@/lib/cache';
import { listenForPushTaps, registerForPush } from '@/lib/notifications';
import { ThemeProvider, useTheme } from '@/lib/theme';

/** Sends the user to the right place for their auth state. */
function AuthGate() {
  const { status, markActivity, foreground, warningSeconds } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const { mode, colors } = useTheme();

  useEffect(() => {
    if (status === 'loading') return;
    const first = segments[0] as string | undefined;
    // auth-callback: the login email's link reopened the app and is finishing sign-in
    const inAuth = first === 'login' || first === 'unlock' || first === 'auth-callback';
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
    <View style={{ flex: 1 }} onTouchStart={markActivity}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="index" />
        <Stack.Protected guard={status === 'signedOut'}>
          <Stack.Screen name="login" />
          <Stack.Screen name="auth-callback" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={status === 'locked'}>
          <Stack.Screen name="unlock" options={{ animation: 'none' }} />
        </Stack.Protected>
        <Stack.Protected guard={status === 'signedIn'}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="qr-scan" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="join" options={{ presentation: 'modal' }} />
        </Stack.Protected>
      </Stack>
      {foreground && status === 'signedIn' && warningSeconds !== null && (
        <View pointerEvents="none" style={{ position: 'absolute', top: '12%', alignSelf: 'center', padding: 10, backgroundColor: '#0B1220', borderRadius: 8 }}>
          <Text accessibilityLiveRegion="polite" style={{ color: '#fff' }}>Locking in {warningSeconds}s</Text>
        </View>
      )}
      {!foreground && <View style={{ ...StyleSheet.absoluteFill, backgroundColor: '#0B1220' }} />}
    </View>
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
