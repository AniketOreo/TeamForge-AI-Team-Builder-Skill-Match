import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const KEY = 'tf.biometricUnlock';

export async function biometricsAvailable(): Promise<boolean> {
  try {
    return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
  } catch {
    return false;
  }
}

export async function isBiometricUnlockEnabled(userId: string): Promise<boolean> {
  const preference = await SecureStore.getItemAsync(KEY);
  return preference === userId || preference === '1';
}

export async function setBiometricUnlockEnabled(userId: string, on: boolean): Promise<void> {
  if (on) await SecureStore.setItemAsync(KEY, userId);
  else await SecureStore.deleteItemAsync(KEY);
}

export async function authenticate(prompt = 'Unlock TeamForge'): Promise<boolean> {
  const res = await LocalAuthentication.authenticateAsync({
    promptMessage: prompt,
    cancelLabel: 'Use login code',
    disableDeviceFallback: true,
    biometricsSecurityLevel: 'strong',
  });
  return res.success;
}
