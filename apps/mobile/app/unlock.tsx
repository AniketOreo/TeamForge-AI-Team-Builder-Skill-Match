import { Feather } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { haptic } from '@/lib/haptics';

// Always dark: a lock screen reads better on a dark surface
const C = { bg: '#0B1220', ring: '#1E3A8A', primary: '#1D4ED8', text: '#F1F5F9', muted: '#94A3B8', border: '#1E293B' };

export default function Unlock() {
  const { unlock, signOut, canUnlockWithBiometrics } = useAuth();
  const [error, setError] = useState<string | null>(null);

  const tryUnlock = useCallback(async () => {
    setError(null);
    if (await unlock()) {
      haptic('success');
    } else {
      setError("Didn't match. Try again or use a login code.");
    }
  }, [unlock]);

  useEffect(() => {
    if (canUnlockWithBiometrics) void tryUnlock();
  }, [tryUnlock, canUnlockWithBiometrics]);


  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', paddingHorizontal: 28, paddingTop: 56, paddingBottom: 24 }}>
      <Avatar name="You" size={72} tone={0} />
      <Text style={{ marginTop: 20, fontSize: 24, fontWeight: '700', color: C.text }}>
        TeamForge locked
      </Text>

      {canUnlockWithBiometrics && <Pressable
        onPress={tryUnlock}
        accessibilityRole="button"
        accessibilityLabel="Unlock with fingerprint"
        style={{ marginTop: 88, width: 148, height: 148, borderRadius: 74, borderWidth: 1, borderColor: C.ring, alignItems: 'center', justifyContent: 'center' }}
      >
        <View style={{ width: 116, height: 116, borderRadius: 58, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="unlock" size={46} color="#FFFFFF" />
        </View>
      </Pressable>}
      <Text style={{ marginTop: 28, fontSize: 16, fontWeight: '500', color: C.text }}>
        {canUnlockWithBiometrics ? 'Verify biometrics to unlock' : 'Use a login code to continue'}
      </Text>
      <Text style={{ marginTop: 6, fontSize: 13, color: error ? '#FCA5A5' : C.muted, textAlign: 'center' }}>
        {error ?? 'Your workspace stays hidden while locked'}
      </Text>

      <View style={{ marginTop: 'auto', width: '100%', gap: 12 }}>
        <Pressable
          onPress={() => { void signOut().catch(() => setError('Could not reset the session. Check your connection and try again.')); }}
          accessibilityRole="button"
          style={{ height: 48, borderRadius: 10, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ color: C.text, fontSize: 15, fontWeight: '500' }}>Use a login code instead</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
