import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { JoinedSheet } from '@/components/JoinedSheet';
import { Button, EmptyState } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { haptic } from '@/lib/haptics';
import { parseJoinCode } from '@/lib/join';
import { useJoinTeam } from '@/lib/queries';
import { useTheme } from '@/lib/theme';

/** Handles teamforge://join?code=XXXX opened from the phone camera or a shared link. */
export default function JoinLink() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { status } = useAuth();
  const { colors } = useTheme();
  const router = useRouter();
  const join = useJoinTeam();
  const [done, setDone] = useState(false);
  const parsed = code ? parseJoinCode(code) : null;

  useEffect(() => {
    if (status !== 'signedIn' || !parsed || join.isPending || done || join.isError) return;
    join.mutateAsync(parsed).then(
      () => { haptic('success'); setDone(true); },
      () => haptic('error'),
    );
  }, [status, parsed]); // eslint-disable-line react-hooks/exhaustive-deps

  if (status === 'signedOut' || status === 'locked') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}>
        <EmptyState icon="lock" title="Sign in to join" body="Sign in first, then open the team link again." />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}>
      {!parsed ? (
        <EmptyState icon="alert-circle" title="Invalid team link" body="Ask your teammate to share the QR code again." />
      ) : join.isError ? (
        <EmptyState
          icon="alert-circle"
          title="Couldn't join"
          body={(join.error as Error)?.message ?? 'Try again.'}
          action={<Button title="Close" variant="secondary" onPress={() => router.replace('/(tabs)')} />}
        />
      ) : !done ? (
        <ActivityIndicator color={colors.primary} />
      ) : null}
      {done ? <JoinedSheet onOpen={() => router.replace('/(tabs)/team')} /> : null}
    </View>
  );
}
