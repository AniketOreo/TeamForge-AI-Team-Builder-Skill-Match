import { ActivityIndicator, View } from 'react-native';
import { useTheme } from '@/lib/theme';

/** Splash while the stored session is restored; AuthGate redirects from here. */
export default function Index() {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}
