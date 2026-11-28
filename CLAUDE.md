# TeamForge AI: context for Claude Code

Microland hackathon, Problem Statement 1: **Team Builder + Skill Match with an agentic AI concierge**. Hybrid mobile app = Expo native shell + Next.js web app in a WebView.
This clone is Aniket's fork (`origin` = AniketOreo, `upstream` = kaisen354). Work on branch **`aniket/mobile-expo`**. Aniket owns the native shell (`apps/mobile`); teammates own web, backend + agent, and the database.

## Where things are
- `apps/mobile`: Expo Router app (SDK 58, React 19.3, RN 0.88.1, TypeScript 6). See `apps/mobile/README.md`.
- `packages/shared`: contracts shared by all parts (bridge messages, API shapes, DB types, web bridge helper, push helper). Change contracts here only.
- `docs/INTEGRATION.md`: how mobile, web, backend and DB connect. Keep it in sync with code.
- `supabase/migrations/0002_mobile_integration.sql`: proposed by mobile (join_team / refresh_join_code RPCs, RLS, agent_actions executed status). Not applied yet.
- Design mockups: https://claude.ai/artifact/Dp7nQGoVQdohd1DKUsKgcc (white/slate, brand blue #1D4ED8, Inter).

## Current state / next steps
1. DONE (2026-11-28): upgraded SDK 54 -> 58 because store Expo Go only runs SDK 58. `tsc --noEmit` passes, `expo-doctor` 20/20, Android bundle builds (1963 modules).
   SDK 58 changes made: removed `newArchEnabled` / `android.edgeToEdgeEnabled` from app.json (no longer allowed); removed `baseUrl` from tsconfig (deprecated in TS 6);
   `WebView<{}>` in AppWebView (webview 14 types `P = undefined` collapse props to never); `StyleSheet.absoluteFill`; `RefreshControl.onRefresh` must return void.
   `expo-speech-recognition` now versions with the SDK (`~58.0.1`).
   Windows: `Remove-Item -Recurse` fails on long paths in node_modules; use `rm -rf node_modules` from Git Bash instead.
2. Run on a phone: `npx expo start --tunnel ngrok` (plain `--tunnel` needs an Expo login on SDK 58; `@expo/ngrok` is a devDependency). LAN mode is blocked by the Windows firewall on the Public network profile.
   Demo mode when `.env` has no Supabase keys; any 6-digit login code works. Not yet confirmed loading on a device.
3. Later: EAS development build for push notifications + voice (`expo-dev-client`, `eas init`, `npm run build:dev`).

## Rules
- Mock mode (`lib/api/mock.ts`) must keep working: it is the demo fallback.
- Never put the Supabase service-role key or LLM key in the mobile app.
- The AI agent only proposes actions (`agent_actions` pending); only the approve endpoint executes them.
- Don't commit or push without asking Aniket.
