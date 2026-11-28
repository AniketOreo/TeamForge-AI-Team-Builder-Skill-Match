import { Feather } from '@expo/vector-icons';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { JoinedSheet } from '@/components/JoinedSheet';
import { Button } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { useJoinTeam } from '@/lib/queries';
import { parseJoinCode } from '@/lib/join';

const C = { bg: '#0B1220', text: '#F1F5F9', muted: '#CBD5E1', chip: '#1E293B' };

export default function QrScan() {
  const router = useRouter();
  const [perm, requestPerm] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joinedTeam, setJoinedTeam] = useState<string | null>(null);
  const join = useJoinTeam();
  const busy = useRef(false);

  async function onScan({ data }: BarcodeScanningResult) {
    if (busy.current || joinedTeam) return;
    const code = parseJoinCode(data);
    if (!code) {
      setError("That QR code isn't a TeamForge team code.");
      return;
    }
    busy.current = true;
    setError(null);
    try {
      const teamId = await join.mutateAsync(code);
      haptic('success');
      setJoinedTeam(teamId);
    } catch (e: any) {
      haptic('error');
      setError(e?.message ?? 'Could not join this team.');
      setTimeout(() => (busy.current = false), 1500);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {perm?.granted ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={joinedTeam ? undefined : onScan}
        />
      ) : null}

      <SafeAreaView style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8 }}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Close scanner" style={styles.round}>
            <Feather name="x" size={20} color="#FFFFFF" />
          </Pressable>
          <Text style={{ color: C.text, fontSize: 16, fontWeight: '600' }}>Scan team QR</Text>
          <Pressable onPress={() => setTorch((t) => !t)} accessibilityRole="button" accessibilityLabel="Torch" style={styles.round}>
            <Feather name={torch ? 'zap-off' : 'zap'} size={18} color="#FFFFFF" />
          </Pressable>
        </View>

        {!perm ? null : !perm.granted ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 }}>
            <Feather name="camera" size={36} color={C.muted} />
            <Text style={{ color: C.text, fontSize: 17, fontWeight: '600', textAlign: 'center' }}>Camera access needed</Text>
            <Text style={{ color: C.muted, fontSize: 14, textAlign: 'center' }}>TeamForge uses the camera only to read team QR codes.</Text>
            <Button title="Allow camera" onPress={requestPerm} style={{ alignSelf: 'stretch' }} />
          </View>
        ) : (
          <View style={{ flex: 1, alignItems: 'center', paddingTop: 72 }}>
            <View style={styles.frame}>
              <View style={[styles.corner, { top: 0, left: 0, borderLeftWidth: 4, borderTopWidth: 4, borderTopLeftRadius: 18 }]} />
              <View style={[styles.corner, { top: 0, right: 0, borderRightWidth: 4, borderTopWidth: 4, borderTopRightRadius: 18 }]} />
              <View style={[styles.corner, { bottom: 0, left: 0, borderLeftWidth: 4, borderBottomWidth: 4, borderBottomLeftRadius: 18 }]} />
              <View style={[styles.corner, { bottom: 0, right: 0, borderRightWidth: 4, borderBottomWidth: 4, borderBottomRightRadius: 18 }]} />
            </View>
            <Text style={{ marginTop: 24, color: error ? '#FCA5A5' : C.muted, fontSize: 14, textAlign: 'center', paddingHorizontal: 32 }}>
              {join.isPending ? 'Joining team…' : error ?? "Point at a teammate's QR. It joins automatically."}
            </Text>
          </View>
        )}
      </SafeAreaView>

      {joinedTeam ? <JoinedSheet onOpen={() => router.replace('/(tabs)/team')} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(15,23,42,0.7)', alignItems: 'center', justifyContent: 'center' },
  frame: { width: 240, height: 240 },
  corner: { position: 'absolute', width: 44, height: 44, borderColor: '#FFFFFF' },
});
