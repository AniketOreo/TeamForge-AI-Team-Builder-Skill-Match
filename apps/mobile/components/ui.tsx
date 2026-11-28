import { Feather } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { font, radius, space, useTheme } from '@/lib/theme';

export type IconName = ComponentProps<typeof Feather>['name'];

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={[{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.lg, padding: space.lg }, style]}>
      {children}
    </View>
  );
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  title, onPress, variant = 'primary', icon, loading, disabled, style, accessibilityLabel,
}: {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const bg = variant === 'primary' ? colors.primary : variant === 'ghost' ? 'transparent' : colors.surface;
  const fg = variant === 'primary' ? colors.primaryText : variant === 'danger' ? colors.danger : colors.text;
  return (
    <Pressable
      onPress={loading || disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, borderColor: variant === 'primary' || variant === 'ghost' ? 'transparent' : colors.borderStrong, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Feather name={icon} size={18} color={fg} /> : null}
          <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, size = 44 }: { icon: IconName; onPress?: () => void; label: string; size?: number }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}
    >
      <Feather name={icon} size={20} color={colors.text} />
    </Pressable>
  );
}

const avatarTones = [
  ['primarySoft', 'primarySoftText'],
  ['successSoft', 'successSoftText'],
  ['warningSoft', 'warningText'],
] as const;

export function Avatar({ name, size = 40, tone }: { name: string; size?: number; tone?: number }) {
  const { colors } = useTheme();
  const initials = name.replace(/\(.*?\)/g, '').trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase() || '+';
  const t = avatarTones[(tone ?? name.length) % avatarTones.length];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors[t[0]], alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors[t[1]], fontWeight: '600', fontSize: size * 0.34 }}>{initials}</Text>
    </View>
  );
}

export type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning';

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const { colors } = useTheme();
  const map = {
    neutral: [colors.surfaceAlt, colors.textMuted],
    primary: [colors.primarySoft, colors.primarySoftText],
    success: [colors.successSoft, colors.successSoftText],
    warning: [colors.warningSoft, colors.warningText],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Text style={{ color: fg, fontSize: 12, fontWeight: '500' }}>{label}</Text>
    </View>
  );
}

export function SectionHeader({ title, right }: { title: string; right?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: space.sm }}>
      <Text style={[font.heading, { color: colors.text, fontSize: 15 }]}>{title}</Text>
      {right ? <Text style={[font.caption, { color: colors.textFaint }]}>{right}</Text> : null}
    </View>
  );
}

export function LevelBar({ level, max = 5 }: { level: number; max?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 4 }} accessibilityLabel={`Level ${level} of ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <View key={i} style={{ width: 20, height: 7, borderRadius: 4, backgroundColor: i < level ? colors.primary : colors.slotOff }} />
      ))}
    </View>
  );
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      onPress={() => onChange(!value)}
      style={{ width: 46, height: 28, borderRadius: 14, padding: 3, backgroundColor: value ? colors.primary : colors.borderStrong, alignItems: value ? 'flex-end' : 'flex-start' }}
    >
      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF' }} />
    </Pressable>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', padding: space.xxl, gap: space.sm }}>
      <Feather name={icon} size={32} color={colors.textFaint} />
      <Text style={[font.heading, { color: colors.text, textAlign: 'center' }]}>{title}</Text>
      <Text style={[font.small, { color: colors.textMuted, textAlign: 'center', lineHeight: 19 }]}>{body}</Text>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  buttonText: { fontSize: 15, fontWeight: '600' },
});
