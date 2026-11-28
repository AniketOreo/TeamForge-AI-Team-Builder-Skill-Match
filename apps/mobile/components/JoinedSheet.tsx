import { Feather } from '@expo/vector-icons';
import { Text, View } from 'react-native';
import { useTeam } from '@/lib/queries';
import { space, useTheme } from '@/lib/theme';
import { Avatar, Button } from './ui';

/** Success sheet after joining a team by QR. */
export function JoinedSheet({ onOpen }: { onOpen: () => void }) {
  const { colors } = useTheme();
  const { data: team } = useTeam();
  const members = team?.members.filter((m) => m.status !== 'open') ?? [];
  return (
    <View
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: space.xxl, paddingBottom: 36, alignItems: 'center', gap: space.lg }}
      accessibilityViewIsModal
    >
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.successSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name="check" size={32} color={colors.success} />
      </View>
      <View style={{ alignItems: 'center', gap: 4 }}>
        <Text style={{ fontSize: 22, fontWeight: '700', color: colors.text }}>Joined {team?.name ?? 'the team'}</Text>
        {team?.projectTitle ? <Text style={{ fontSize: 14, color: colors.textMuted }}>{team.projectTitle}</Text> : null}
      </View>
      <View style={{ flexDirection: 'row' }}>
        {members.slice(0, 5).map((m, i) => (
          <View key={i} style={{ marginLeft: i ? -8 : 0, borderWidth: 2, borderColor: colors.surface, borderRadius: 20 }}>
            <Avatar name={m.fullName} size={34} tone={i} />
          </View>
        ))}
      </View>
      <Button title="Open team" onPress={onOpen} style={{ alignSelf: 'stretch' }} />
    </View>
  );
}
