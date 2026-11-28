import { useFocusEffect, useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview';
import { useAuth } from '@/lib/auth';
import { buildBootScript, buildDispatchScript, parseWebToNative, type NativeToWeb, type WebToNative } from '@/lib/bridge';
import { config } from '@/lib/config';
import { haptic } from '@/lib/haptics';
import { useOnline } from '@/lib/network';
import { useTheme } from '@/lib/theme';
import { Button, EmptyState } from './ui';

export interface AppWebViewHandle {
  send: (msg: NativeToWeb) => void;
}

interface Props {
  /** Web route, e.g. "/feed" */
  path: string;
  /** Extra handling for messages this screen cares about (runs after the shared handler). */
  onWebMessage?: (msg: WebToNative) => void;
}

/**
 * The hybrid core: hosts a page of the Next.js app, hands it the session and theme,
 * and turns its bridge messages into native actions.
 */
export const AppWebView = forwardRef<AppWebViewHandle, Props>(function AppWebView({ path, onWebMessage }, ref) {
  const webRef = useRef<WebView<{}>>(null);
  const { session, signOut } = useAuth();
  const { mode, colors } = useTheme();
  const online = useOnline();
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const canGoBack = useRef(false);

  const send = useCallback((msg: NativeToWeb) => {
    webRef.current?.injectJavaScript(buildDispatchScript(msg));
  }, []);
  useImperativeHandle(ref, () => ({ send }), [send]);

  // Boot script is computed once per mount; later changes are pushed as messages
  const boot = useMemo(
    () => buildBootScript({ accessToken: session?.accessToken ?? null, refreshToken: session?.refreshToken ?? null, theme: mode }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => { if (ready) send({ type: 'THEME', mode }); }, [mode, ready, send]);
  useEffect(() => { if (ready) send({ type: 'NETWORK', online }); }, [online, ready, send]);
  useEffect(() => {
    if (!ready) return;
    if (session) send({ type: 'AUTH', accessToken: session.accessToken, refreshToken: session.refreshToken });
    else send({ type: 'SIGNED_OUT' });
  }, [session?.accessToken, ready, send]); // eslint-disable-line react-hooks/exhaustive-deps

  // Android back button navigates inside the web page first
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (canGoBack.current) {
          webRef.current?.goBack();
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, []),
  );

  const onMessage = useCallback(
    (e: WebViewMessageEvent) => {
      if (!e.nativeEvent.url.startsWith(config.webUrl)) return; // only trust our own origin
      const msg = parseWebToNative(e.nativeEvent.data);
      if (!msg) return;
      switch (msg.type) {
        case 'READY':
          setReady(true);
          break;
        case 'OPEN_QR_SCAN':
          router.push('/qr-scan');
          break;
        case 'SHOW_TEAM':
          router.push('/(tabs)/team');
          break;
        case 'HAPTIC':
          haptic(msg.kind);
          break;
        case 'ACTION_APPROVED':
          haptic('success');
          break;
        case 'OPEN_EXTERNAL':
          Linking.openURL(msg.url).catch(() => {});
          break;
        case 'LOGOUT':
          signOut();
          break;
      }
      onWebMessage?.(msg);
    },
    [router, signOut, onWebMessage],
  );

  const allowNavigation = useCallback((req: WebViewNavigation) => {
    if (req.url.startsWith(config.webUrl) || req.url.startsWith('about:')) return true;
    Linking.openURL(req.url).catch(() => {});
    return false;
  }, []);

  if (!config.webUrl) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}>
        <EmptyState
          icon="globe"
          title="Web app not connected"
          body={`Set EXPO_PUBLIC_WEB_URL in apps/mobile/.env to the deployed web app (or http://<laptop-ip>:3000), then restart Expo.\n\nThis tab will load ${path} from it.`}
        />
      </View>
    );
  }

  if (failed) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}>
        <EmptyState
          icon={online ? 'alert-circle' : 'wifi-off'}
          title={online ? "Couldn't load this page" : "You're offline"}
          body={online ? 'The web app did not respond.' : 'This tab needs a connection. Team and Profile still work offline.'}
          action={<Button title="Try again" variant="secondary" icon="refresh-cw" onPress={() => setFailed(false)} style={{ marginTop: 8 }} />}
        />
      </View>
    );
  }

  return (
    <WebView<{}>
      ref={webRef}
      source={{ uri: `${config.webUrl}${path}` }}
      injectedJavaScriptBeforeContentLoaded={boot}
      onMessage={onMessage}
      onLoadEnd={() => setReady(true)}
      onError={() => setFailed(true)}
      onHttpError={(e) => { if (e.nativeEvent.statusCode >= 500) setFailed(true); }}
      onNavigationStateChange={(s) => { canGoBack.current = s.canGoBack; }}
      onShouldStartLoadWithRequest={allowNavigation}
      originWhitelist={['https://*', 'http://*']}
      startInLoadingState
      renderLoading={() => (
        <View style={{ ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      )}
      cacheEnabled
      cacheMode="LOAD_CACHE_ELSE_NETWORK"
      pullToRefreshEnabled
      setSupportMultipleWindows={false}
      allowsBackForwardNavigationGestures
      style={{ flex: 1, backgroundColor: colors.bg }}
    />
  );
});
