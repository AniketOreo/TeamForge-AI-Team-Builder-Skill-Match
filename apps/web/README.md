# TeamForge web app (`apps/web`)

React + Vite + Tailwind. It runs inside the Expo app's WebView and in any browser.
It talks to two things:

- **The TeamForge API** (`apps/api`) for everything that needs the AI or must be checked on the server:
  `/agent`, `/actions/:id/approve|reject`, `/match`, `/invites/:id/accept|decline`, `/teams/join`, `/profile/embed`.
  Every call sends the signed-in user's Supabase token (`src/lib/api.ts`).
- **Supabase directly** for reads and own-profile edits. Row Level Security decides what each user can see.
  Only the public anon / publishable key is used here, never the secret key.

## Run it

```powershell
cd apps\web
npm install
copy .env.example .env   # then fill in the 3 values
npm run dev              # http://localhost:5173
```

Keep the API running (`npm run dev` in `apps\api`). The API only accepts browser calls from the origins in its
`WEB_ORIGINS`, which defaults to `http://localhost:5173`, so the dev server uses that port strictly.

Sign in with your email: you get a 6-digit code, the same as in the mobile app (Supabase setup in
[Email sign-in](../mobile/README.md#email-sign-in)). For a demo student, choose **Sign in with a password instead** and use
`aarav.sharma@demo.teamforge.app` with the `SEED_PASSWORD` from `apps/api/.env`; demo addresses can't receive email.

## Screens

| Tab | What it does |
|---|---|
| Assistant | Ask for teammates in plain words. Shows the suggested team with the reason for each pick, then one approval slip per action (create team, send invite). Nothing happens until you approve; invites unlock after the team is approved. |
| Projects | Every project with its required skills. Open one to see ranked students (`/match`, no AI needed). |
| Teams | Invites you received (join or decline), your teams with members and a QR code of the join code, join by code, recent messages. |
| Profile | Name, college, bio, skill levels (1 to 5) and free days. Saving refreshes your embedding so matching uses the new details. |

The open tab is kept in the URL hash (`#ask`, `#projects`, `#teams`, `#me`), so the native shell can open a tab directly, for example from a push notification.

## Files

```
src/
  lib/        supabase client, API client (adds the token), types, session hook
  components/ ApprovalSlip (the approve/reject card), PersonRow, small UI parts
  screens/    SignIn, Concierge, Match, Teams, Profile
  App.tsx     signed-in shell with the bottom tabs
```

## Build for the WebView

`npm run build` writes static files to `dist/`. Host them anywhere (Vercel, Netlify, Firebase Hosting),
add that URL to the API's `WEB_ORIGINS`, and point the Expo WebView at it.
