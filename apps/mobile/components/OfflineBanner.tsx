import { Feather } from '@expo/vector-icons';
import { Text, View } from 'react-native';
import { useOnline } from '@/lib/network';
import { radius, space, useTheme } from '@/lib/theme';

export function OfflineBanner({ updatedAt }: { updatedAt?: number }) {
  const online = useOnline();
  const { colors } = useTheme();
  if (online) return null;
  const mins = updatedAt ? Math.max(0, Math.round((Date.now() - updatedAt) / 60000)) : null;
  return (
    <View
      accessibilityRole="alert"
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.warningSoft, borderRadius: radius.md, paddingVertical: 9, paddingHorizontal: space.md, marginBottom: space.md }}
    >
      <Feather name="wifi-off" size={16} color={colors.warningText} />
      <Text style={{ color: colors.warningText, fontSize: 13, flex: 1 }}>
        You're offline{mins != null ? ` · showing data saved ${mins === 0 ? 'just now' : `${mins} min ago`}` : ''}
      </Text>
    </View>
  );
}
