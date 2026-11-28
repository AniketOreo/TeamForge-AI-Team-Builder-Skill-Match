# Mobile: Expo native shell

The native layer of TeamForge AI. It owns everything that should feel native and hosts the web app (`apps/web`) in a WebView for Discover and Concierge.

**Works without a backend**: with no Supabase keys in `.env` the app runs on built-in demo data (`lib/api/mock.ts`), so UI work and demos never block on other teams.

## Run it

```bash
cd apps/mobile
npm install
npx expo install --fix        # aligns native package versions with your Expo SDK
cp .env.example .env          # leave empty for demo mode
npx expo start                # scan the QR with Expo Go
```

Expo Go on the Play Store only runs the **latest** SDK. If it says the project is incompatible, upgrade: `npx expo install expo@latest && npx expo install --fix`.

Network blocks the connection? `npm run start:tunnel`.

### Push notifications and voice input need a development build

```bash
npm i -g eas-cli && eas login
npx expo install expo-dev-client
eas init                      # writes extra.eas.projectId into app.json
npm run build:dev             # cloud build, install the APK from the link
npx expo start --dev-client
```

Demo day: `npm run build:preview` gives a standalone APK that runs without your laptop.

## What's where

| Path | What |
|---|---|
| `app/_layout.tsx` | Providers + auth gate (signedOut → login, locked → unlock, signedIn → tabs) |
| `app/login.tsx`, `app/unlock.tsx` | Email OTP sign-in, fingerprint unlock |
| `app/(tabs)/index.tsx` | Discover → WebView `/feed` |
| `app/(tabs)/concierge.tsx` | Concierge → WebView `/concierge` + native mic button |
| `app/(tabs)/team.tsx` | Native: team, expiring QR code, members |
| `app/(tabs)/profile.tsx` | Native: skills, availability, theme, biometrics, push toggles |
| `app/qr-scan.tsx`, `app/join.tsx` | Camera scanner, `teamforge://join?code=` deep link |
| `components/AppWebView.tsx` | The hybrid core: session + theme injection, bridge, origin lock, Android back, offline fallback |
| `lib/api/` | `MobileApi` interface with `supabase.ts` (real) and `mock.ts` (demo) |
| `lib/auth.tsx` | Supabase session in SecureStore (chunked), biometric lock state |
| `lib/cache.tsx`, `lib/network.ts` | TanStack Query persisted to AsyncStorage: Team and Profile work offline |
| `lib/notifications.ts` | Push token → `users.push_token`, tap → route |
| `lib/voice.ts` | Speech recognition, loaded lazily so Expo Go doesn't crash |
| `../../packages/shared` | Contracts shared with web and backend |

How the other parts plug in: **[docs/INTEGRATION.md](../../docs/INTEGRATION.md)**.

## Demo script

1. Open the app → fingerprint unlock.
2. Discover loads already signed in. Profile → Theme → Dark: native and web switch together.
3. Concierge → mic → speak the goal → approve an invite (haptic) → second phone gets a push.
4. Team → show QR → second phone scans → joins with a haptic and the success sheet.
5. Airplane mode → Team and Profile still load with the offline banner.
# Testing biometric auto-lock

Set `EXPO_PUBLIC_DEMO_FAST=true` and restart Expo for a 20-second idle limit, 8-second background grace, and 90-second absolute cap. The defaults are 2 minutes, 30 seconds, and 15 minutes. The warning appears 10 seconds before expiry.

On an Android phone with an enrolled fingerprint, sign in by email and accept the biometric prompt, or enable biometrics from Profile. Let the idle limit expire, cancel the unlock prompt, then confirm that the app remains locked. Retry with your fingerprint. Test both a quick app switch and a switch longer than the background grace period. Use a development build to test Face ID on iOS. The old biometric preference is migrated to the restored account after a successful biometric unlock.

Supabase sessions continue to use native SecureStore. This integration gates app access and the WebView. SecureStore reads retain the existing OS access policy and do not individually prompt for biometrics. Invitation approval step-up is a separate integration.
