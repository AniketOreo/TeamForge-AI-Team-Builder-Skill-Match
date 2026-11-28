/**
 * Speech-to-text for the concierge. expo-speech-recognition is a native module that
 * is NOT in Expo Go, so it is loaded lazily and the mic button hides when unavailable.
 */
import { requireOptionalNativeModule } from 'expo';

type Sub = { remove: () => void };
type SpeechModule = {
  requestPermissionsAsync: () => Promise<{ granted: boolean }>;
  start: (opts: { lang: string; interimResults: boolean; continuous: boolean }) => void;
  stop: () => void;
  addListener: (event: string, cb: (e: any) => void) => Sub;
};

let mod: SpeechModule | null | undefined;

function load(): SpeechModule | null {
  if (mod !== undefined) return mod;
  // Check for the native side first. A lazy require() whose module throws while loading is
  // reported by Metro as a fatal error (not to our catch), which crashes the app in Expo Go.
  if (!requireOptionalNativeModule('ExpoSpeechRecognition')) return (mod = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('expo-speech-recognition').ExpoSpeechRecognitionModule as SpeechModule;
  } catch {
    mod = null;
  }
  return mod;
}

export const voiceAvailable = () => load() !== null;

export interface VoiceHandlers {
  onText: (text: string, final: boolean) => void;
  onEnd: () => void;
  onError: (message: string) => void;
}

/** Starts listening. Returns a stop function. */
export async function startVoice(h: VoiceHandlers): Promise<() => void> {
  const m = load();
  if (!m) {
    h.onError('Voice input needs the development build (not available in Expo Go).');
    return () => {};
  }
  const perm = await m.requestPermissionsAsync();
  if (!perm.granted) {
    h.onError('Microphone permission was denied.');
    return () => {};
  }
  const subs: Sub[] = [
    m.addListener('result', (e) => h.onText(e?.results?.[0]?.transcript ?? '', !!e?.isFinal)),
    m.addListener('error', (e) => h.onError(e?.message ?? 'Voice input failed.')),
    m.addListener('end', () => {
      subs.forEach((s) => s.remove());
      h.onEnd();
    }),
  ];
  m.start({ lang: 'en-IN', interimResults: true, continuous: false });
  return () => m.stop();
}
