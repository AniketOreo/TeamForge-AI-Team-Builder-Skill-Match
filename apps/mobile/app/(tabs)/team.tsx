import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, Share, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { joinLink, type MemberStatus } from '@teamforge/shared';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Avatar, Badge, Button, Card, EmptyState, SectionHeader, type BadgeTone } from '@/components/ui';
import { useRefreshJoinCode, useTeam } from '@/lib/queries';
import { font, radius, space, useTheme } from '@/lib/theme';

const statusBadge: Record<MemberStatus, { label: string; tone: BadgeTone }> = {
  owner: { label: 'Owner', tone: 'neutral' },
  joined: { label: 'Joined', tone: 'success' },
  invited: { label: 'Invited', tone: 'warning' },
  open: { label: 'Open', tone: 'neutral' },
};

function useCountdown(iso: string | null | undefined) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!iso) return null;
  const left = Math.max(0, new Date(iso).getTime() - now);
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return { expired: left === 0, label: `${m}:${String(s).padStart(2, '0')}` };
}

export default function TeamScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { data: team, isLoading, refetch, isRefetching, dataUpdatedAt } = useTeam();
  const refresh = useRefreshJoinCode();
  const countdown = useCountdown(team?.joinCodeExpiresAt);

  // Expired code: ask for a fresh one automatically
  useEffect(() => {
    if (team && countdown?.expired && !refresh.isPending) refresh.mutate(team.id);
  }, [countdown?.expired]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!isLoading && !team) {
    return (
      <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center' }}>
        <EmptyState
          icon="users"
          title="You're not on a team yet"
          body="Scan a teammate's QR code, or ask the concierge to build a team for your project."
          action={
            <View style={{ gap: 10, marginTop: 12, alignSelf: 'stretch' }}>
              <Button title="Scan a team code" icon="maximize" onPress={() => router.push('/qr-scan')} />
              <Button title="Open Concierge" variant="secondary" onPress={() => router.push('/(tabs)/concierge')} />
            </View>
          }
        />
      </SafeAreaView>
    );
  }

  const filled = team?.members.filter((m) => m.status !== 'open').length ?? 0;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: space.xl, gap: space.lg }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { void refetch(); }} tintColor={colors.primary} />}
      >
        <OfflineBanner updatedAt={dataUpdatedAt} />
        <View>
          <Text style={[font.small, { color: colors.textMuted }]}>{[team?.domain, team?.projectTitle].filter(Boolean).join(' · ')}</Text>
          <Text style={[font.title, { color: colors.text }]}>{team?.name ?? ' '}</Text>
        </View>

        <Card style={{ alignItems: 'center', gap: space.md }}>
          <View style={{ padding: 10, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: '#FFFFFF' }}>
            {team?.joinCode ? (
              <QRCode value={joinLink(team.joinCode)} size={168} color="#0B1220" backgroundColor="#FFFFFF" />
            ) : (
              <View style={{ width: 168, height: 168 }} />
            )}
          </View>
          <View style={{ alignItems: 'center', gap: 2 }}>
            <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>Scan to join this team</Text>
            <Text style={[font.caption, { color: colors.textMuted }]}>
              {team?.joinCode ? `Code ${team.joinCode}` : 'No code yet'}
              {countdown && !countdown.expired ? ` · expires in ${countdown.label}` : ''}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: space.sm, alignSelf: 'stretch' }}>
            <Button title="Scan a code" icon="maximize" style={{ flex: 1 }} onPress={() => router.push('/qr-scan')} />
            <Button
              title="Share"
              icon="share-2"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => team?.joinCode && Share.share({ message: `Join ${team.name} on TeamForge: ${joinLink(team.joinCode)}` })}
            />
          </View>
          <Button
            title="New code"
            variant="ghost"
            icon="refresh-cw"
            loading={refresh.isPending}
            onPress={() => team && refresh.mutate(team.id)}
          />
        </Card>

        <View>
          <SectionHeader title="Members" right={`${filled} of ${team?.rolesNeeded ?? 4} roles filled`} />
          <Card style={{ padding: 0 }}>
            {team?.members.map((m, i) => (
              <View
                key={`${m.userId ?? 'open'}-${i}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 10, paddingHorizontal: space.lg, borderTopWidth: i ? 1 : 0, borderColor: colors.border }}
              >
                <Avatar name={m.status === 'open' ? '+' : m.fullName} size={36} tone={i} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: '500', color: colors.text }}>{m.fullName}</Text>
                  <Text style={[font.caption, { color: colors.textMuted }]}>{m.role}</Text>
                </View>
                <Badge {...statusBadge[m.status]} />
              </View>
            ))}
          </Card>
        </View>

        {team?.members.some((m) => m.status === 'open') ? (
          <Button
            title={`Find a ${team.members.find((m) => m.status === 'open')?.role.toLowerCase() ?? 'teammate'} with Concierge`}
            variant="secondary"
            icon="message-square"
            onPress={() => router.push('/(tabs)/concierge')}
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
