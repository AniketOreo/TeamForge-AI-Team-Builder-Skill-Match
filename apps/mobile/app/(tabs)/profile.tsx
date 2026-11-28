import { useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Avatar, Badge, Button, Card, LevelBar, SectionHeader, Toggle } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { authenticate, biometricsAvailable, isBiometricUnlockEnabled, setBiometricUnlockEnabled } from '@/lib/biometrics';
import { config, USE_MOCKS } from '@/lib/config';
import { registerForPush } from '@/lib/notifications';
import { useProfile } from '@/lib/queries';
import { font, radius, space, useTheme, type ThemePreference } from '@/lib/theme';

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const SLOTS = ['Morn', 'Aft', 'Eve'];

export default function ProfileScreen() {
  const { colors, preference, setPreference } = useTheme();
  const { signOut } = useAuth();
  const { data: p, refetch, isRefetching, dataUpdatedAt } = useProfile();
  const [bioOk, setBioOk] = useState(false);
  const [bioOn, setBioOn] = useState(false);
  const [pushOn, setPushOn] = useState(true);

  useEffect(() => {
    biometricsAvailable().then(setBioOk);
    isBiometricUnlockEnabled().then(setBioOn);
  }, []);

  async function toggleBio(on: boolean) {
    if (on && !(await authenticate('Confirm to turn on fingerprint unlock'))) return;
    await setBiometricUnlockEnabled(on);
    setBioOn(on);
  }

  async function togglePush(on: boolean) {
    setPushOn(on);
    if (on) await registerForPush();
  }

  const row = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: space.md, paddingVertical: 12, paddingHorizontal: space.lg };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: space.xl, gap: space.lg }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { void refetch(); }} tintColor={colors.primary} />}
      >
        <OfflineBanner updatedAt={dataUpdatedAt} />

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Avatar name={p?.fullName ?? ' '} size={60} tone={2} />
          <View style={{ flex: 1 }}>
            <Text style={[font.title, { color: colors.text, fontSize: 22 }]}>{p?.fullName ?? ' '}</Text>
            <Text style={[font.small, { color: colors.textMuted }]}>
              {[p?.college, p ? `${p.teamCount} team${p.teamCount === 1 ? '' : 's'}` : null].filter(Boolean).join(' · ')}
            </Text>
          </View>
          {USE_MOCKS ? <Badge label="Demo data" tone="warning" /> : null}
        </View>

        <Card style={{ gap: 12 }}>
          <SectionHeader title="Skills" right="Level 1–5" />
          {p?.skills.map((s) => (
            <View key={s.name} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ flex: 1, fontSize: 14, color: colors.text }}>{s.name}</Text>
              <LevelBar level={s.level} />
            </View>
          ))}
          {p && p.skills.length === 0 ? <Text style={{ color: colors.textMuted }}>No skills added yet.</Text> : null}
        </Card>

        <Card>
          <SectionHeader title="Availability" />
          <View style={{ flexDirection: 'row', marginBottom: 4 }}>
            <View style={{ width: 44 }} />
            {DAYS.map((d, i) => (
              <Text key={i} style={{ flex: 1, textAlign: 'center', fontSize: 11, color: colors.textFaint }}>{d}</Text>
            ))}
          </View>
          {SLOTS.map((slot, si) => (
            <View key={slot} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
              <Text style={{ width: 44, fontSize: 11, color: colors.textMuted }}>{slot}</Text>
              {DAYS.map((_, di) => (
                <View key={di} style={{ flex: 1, paddingHorizontal: 2 }}>
                  <View style={{ height: 24, borderRadius: 6, backgroundColor: p?.availability[di]?.[si] ? colors.success : colors.slotOff }} />
                </View>
              ))}
            </View>
          ))}
        </Card>

        <Card style={{ padding: 0 }}>
          <View style={row}>
            <Text style={{ flex: 1, fontSize: 14, color: colors.text }}>Theme</Text>
            <View style={{ flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: 3 }}>
              {(['light', 'dark', 'system'] as ThemePreference[]).map((opt) => {
                const on = preference === opt;
                return (
                  <Pressable
                    key={opt}
                    onPress={() => setPreference(opt)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={{ paddingHorizontal: 10, height: 30, justifyContent: 'center', borderRadius: radius.sm, backgroundColor: on ? colors.surface : 'transparent' }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: on ? '600' : '400', color: on ? colors.text : colors.textMuted }}>
                      {opt[0].toUpperCase() + opt.slice(1)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          {bioOk ? (
            <View style={[row, { borderTopWidth: 1, borderColor: colors.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, color: colors.text }}>Fingerprint unlock</Text>
                <Text style={{ fontSize: 12, color: colors.textMuted }}>Ask on every app open</Text>
              </View>
              <Toggle value={bioOn} onChange={toggleBio} label="Fingerprint unlock" />
            </View>
          ) : null}
          <View style={[row, { borderTopWidth: 1, borderColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, color: colors.text }}>Invite notifications</Text>
              <Text style={{ fontSize: 12, color: colors.textMuted }}>Push when someone invites you</Text>
            </View>
            <Toggle value={pushOn} onChange={togglePush} label="Invite notifications" />
          </View>
        </Card>

        <Button title="Sign out" variant="danger" icon="log-out" onPress={signOut} />
        <Text style={{ textAlign: 'center', fontSize: 11, color: colors.textFaint }}>
          TeamForge {config.appVersion}
          {USE_MOCKS ? ' · demo mode' : ''}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
