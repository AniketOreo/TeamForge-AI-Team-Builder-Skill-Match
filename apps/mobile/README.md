# Mobile – Expo native shell

The native layer of TeamForge AI. It owns everything that should feel truly native and loads the web app inside a WebView.

## Folders
| Folder | What goes here |
|---|---|
| `app/` | Expo Router screens: `login`, `(tabs)/home` (WebView), `profile`, `settings`, `qr-scan`, `qr-show` |
| `components/` | Reusable native UI (buttons, avatar, skill chips, theme toggle) |
| `lib/` | `bridge.ts` (WebView postMessage), `biometrics.ts`, `notifications.ts`, `cache.ts`, `supabase.ts` |

## Native features
- Biometric login – `expo-local-authentication` + `expo-secure-store`
- Push notifications – `expo-notifications`
- QR show/scan – `react-native-qrcode-svg` + `expo-camera`
- Offline cache – TanStack Query persist + AsyncStorage
- Light/dark theme – NativeWind, synced to the WebView

## Setup
```bash
npx create-expo-app@latest . --template tabs
cp .env.example .env
npx expo start
```
