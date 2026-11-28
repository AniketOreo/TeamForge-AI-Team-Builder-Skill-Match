import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppWebView, type AppWebViewHandle } from '@/components/AppWebView';
import { useTheme } from '@/lib/theme';

/** Discover tab = the web app's /feed (projects, search, filters). */
export default function Discover() {
  const { colors } = useTheme();
  const web = useRef<AppWebViewHandle>(null);
  const { path } = useLocalSearchParams<{ path?: string }>();

  // A tapped push notification can deep-link to any web route
  useEffect(() => {
    if (path) web.current?.send({ type: 'NAVIGATE', path });
  }, [path]);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <AppWebView ref={web} path="/feed" />
    </SafeAreaView>
  );
}
