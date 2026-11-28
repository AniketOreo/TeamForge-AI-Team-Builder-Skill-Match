import { Feather } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';
import { radius, space } from '@/lib/theme';

const C = { bg: '#0F172A', text: '#F1F5F9', muted: '#94A3B8', accent: '#3B82F6', border: '#1E293B' };

/** Bottom sheet shown while speech recognition is listening. */
export function VoiceSheet({ text, error, onStop, onCancel }: { text: string; error: string | null; onStop: () => void; onCancel: () => void }) {
  return (
    <View
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: C.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: space.xl, paddingBottom: 28, alignItems: 'center', gap: space.lg, borderTopWidth: 1, borderColor: C.border }}
      accessibilityViewIsModal
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: error ? '#F87171' : C.accent }} />
        <Text style={{ color: error ? '#FCA5A5' : '#93C5FD', fontSize: 13, fontWeight: '500' }}>{error ? 'Voice input stopped' : 'Listening…'}</Text>
      </View>
      <Text style={{ color: error ? C.muted : C.text, fontSize: 19, lineHeight: 26, textAlign: 'center', fontWeight: '500', minHeight: 52 }}>
        {error ?? (text || 'Say what you are building and the roles you need')}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 28 }}>
        <Pressable onPress={onCancel} accessibilityRole="button" accessibilityLabel="Cancel" style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="x" size={20} color={C.text} />
        </Pressable>
        {!error ? (
          <Pressable onPress={onStop} accessibilityRole="button" accessibilityLabel="Stop and send" style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 22, height: 22, borderRadius: radius.sm - 2, backgroundColor: '#FFFFFF' }} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
