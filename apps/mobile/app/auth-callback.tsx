import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button, EmptyState } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useTheme } from '@/lib/theme';

/**
 * The login email's link lands here (exp://…/--/auth-callback#access_token=… in Expo Go).
 * Expo Router drops the #fragment, so read the full URL from expo-linking.
 * On success the auth state changes and AuthGate moves on to the tabs.
 */
export default function AuthCallback() {
  const url = Linking.useLinkingURL();
  const { completeEmailLink } = useAuth();
  const { colors } = useTheme();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!url || handled.current === url) return;
    handled.current = url;
    completeEmailLink(url).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [url, completeEmailLink]);

  return (
    <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}>
      {error ? (
        <EmptyState
          icon="alert-circle"
          title="That login link didn't work"
          body={`${error}\n\nLinks expire after a while and work once. Request a new code or link.`}
          action={<Button title="Back to sign in" variant="secondary" onPress={() => router.replace('/login')} style={{ marginTop: 8 }} />}
        />
      ) : (
        <ActivityIndicator color={colors.primary} />
      )}
    </View>
  );
}
