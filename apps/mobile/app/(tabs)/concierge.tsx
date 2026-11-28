import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppWebView, type AppWebViewHandle } from '@/components/AppWebView';
import { VoiceSheet } from '@/components/VoiceSheet';
import type { WebToNative } from '@/lib/bridge';
import { haptic } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';
import { startVoice, voiceAvailable } from '@/lib/voice';

/**
 * Concierge tab = the web app's /concierge (agent chat + approval cards),
 * plus a native mic button that speaks into the chat box.
 */
export default function Concierge() {
  const { colors } = useTheme();
  const web = useRef<AppWebViewHandle>(null);
  const { path } = useLocalSearchParams<{ path?: string }>();
  const [listening, setListening] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const stopRef = useRef<() => void>(() => {});
  const cancelled = useRef(false);

  useEffect(() => {
    if (path) web.current?.send({ type: 'NAVIGATE', path });
  }, [path]);

  const listen = useCallback(async () => {
    haptic('light');
    cancelled.current = false;
    setText('');
    setError(null);
    setListening(true);
    stopRef.current = await startVoice({
      onText: (t, final) => {
        setText(t);
        if (final && t && !cancelled.current) web.current?.send({ type: 'VOICE_RESULT', text: t, final: true });
      },
      onEnd: () => {
        if (!cancelled.current) setListening(false);
      },
      onError: (m) => setError(m),
    });
  }, []);

  const onWebMessage = useCallback(
    (msg: WebToNative) => {
      if (msg.type === 'START_VOICE') listen();
      if (msg.type === 'STOP_VOICE') stopRef.current();
    },
    [listen],
  );

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flex: 1 }}>
        <AppWebView ref={web} path="/concierge" onWebMessage={onWebMessage} />

        {voiceAvailable() && !listening ? (
          <Pressable
            onPress={listen}
            accessibilityRole="button"
            accessibilityLabel="Speak your goal"
            style={{ position: 'absolute', right: 16, bottom: 84, width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', elevation: 4 }}
          >
            <Feather name="mic" size={22} color="#FFFFFF" />
          </Pressable>
        ) : null}

        {listening ? (
          <VoiceSheet
            text={text}
            error={error}
            onStop={() => stopRef.current()}
            onCancel={() => {
              cancelled.current = true;
              stopRef.current();
              setListening(false);
            }}
          />
        ) : null}
      </View>
    </SafeAreaView>
  );
}
