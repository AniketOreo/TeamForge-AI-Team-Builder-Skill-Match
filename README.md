# TeamForge AI 

> **Team Builder + Skill Match, with an agentic AI concierge.** A hybrid mobile app (native shell + WebView) that helps students find the right teammates, match skills to projects, and form teams with help from an AI agent. The user approves every action the agent takes.

Built for the **Microland Hackathon**, *Hybrid Mobile App* challenge (Problem Statement 1).

---

## 💡 Utility: what this project does

Students struggle to find the right teammates for hackathons and projects. Skills, availability and interests are scattered across chats and spreadsheets. TeamForge AI brings this together in one place.

- **Profiles that mean something.** Students list their skills (with proficiency) and when they're available.
- **Project discovery.** Browse, search and filter projects by domain, required skills and availability.
- **Explainable matching.** Every match comes with a *"why"*, e.g. *React 4/5 · free weekends · previous fintech project*.
- **AI team concierge.** Ask something like *"Build my team for a fintech hack (need React + backend + pitch)"*. The agent finds matching candidates, drafts intro messages, and suggests a role split and next steps.
- **Human in control.** The AI never sends, invites or books on its own. Every action becomes an approval card (**Approve / Edit / Reject**).
- **Join instantly.** Scan a team's QR code to join on the spot.
- **Native experience.** Biometric login, push notifications for invites, offline access, light/dark theme and voice input.

**Who it's for:** students, hackathon organisers, college clubs, and anyone forming small project teams quickly.

---

## 🧰 Tech Stack

| Layer | Choice | Trade-off | Upgrade path |
|---|---|---|---|
| **Mobile shell** | Expo (React Native) | The managed workflow limits some native modules, but it's far faster to build with than native Android/iOS | Run `expo prebuild` to switch to bare React Native when custom native code is needed |
| **Web layer** | React + Vite + Tailwind | A client-rendered SPA inside a WebView is quick to build but has no SEO and some WebView latency | Move shared screens to Next.js, or make the busiest screens fully native |
| **Database & auth** | Supabase (Postgres + Auth + RLS) | You depend on a managed vendor and its free-tier limits, in exchange for speed and relational queries | It's plain Postgres, so it can move to Cloud SQL / RDS with no rewrite. Add read replicas later |
| **Matching** | SQL queries + skill-overlap score, pgvector next | Fast, explainable and needs no ML, but misses semantic similarity | Add pgvector embeddings so "React" also matches "frontend web dev" |
| **AI agent** | LLM tool calling through a Node API (Express/Fastify) | A single agent with 3 bounded tools is reliable and demoable, but less autonomous than multi-agent setups | Add tools one at a time (`book_meeting`, `summarize_profile`) through the same approval pipeline. A provider wrapper lets you swap OpenAI / Gemini / Claude |
| **Approval flow** | `agent_actions` table with a `status` column | Polling is simple, but not instant | Turn on Supabase Realtime so Approve cards appear instantly |

### 📱 Native features

| Feature | Choice | Trade-off | Upgrade path |
|---|---|---|---|
| Biometrics | `expo-local-authentication` | — | Store the session token in `expo-secure-store` |
| Offline cache | AsyncStorage | Simple key-value storage only | React Query with a persisted cache, or SQLite |
| Push notifications | `expo-notifications` (Expo Push) | A wrapper over FCM/APNs | Use FCM directly at scale |
| QR join | `expo-camera` + signed team-invite token | — | — |
| Voice input | `expo-speech-recognition` (on-device) | Accuracy varies by phone | Cloud speech-to-text such as Whisper |

### ☁️ Hosting

| Part | Choice | Trade-off | Upgrade path |
|---|---|---|---|
| Web | Vercel | — | Add a CDN |
| API | Cloud Run or Render | Render's free tier has cold starts. Cloud Run autoscales and scales to zero | Add Redis caching as traffic grows |

### 🔐 Security

- **Row Level Security (RLS)** on every table
- **HTTPS** everywhere
- **LLM API keys only on the server**, never in the mobile or web app
- **Rate limiting** on the API
- **Human approval** before any AI action is carried out

## Repository layout

| Path | Owner | What |
|---|---|---|
| `apps/mobile` | Mobile | Expo native shell: login, biometrics, WebView tabs, QR, push, offline. Runs on demo data until the backend is ready. See its README. |
| `apps/web` | Web | Next.js pages shown in the WebView (`/feed`, `/concierge`) + API routes |
| `packages/shared` | Everyone | Contracts: bridge messages, API shapes, DB row types, web bridge helper, push helper |
| `supabase/` | Database | Schema, RLS, RPCs, seed |
| `docs/INTEGRATION.md` | Everyone | **How the parts connect: read this before wiring anything** |

## 📲 Try the mobile app

No setup needed: install **Expo Go** (Play Store / App Store, SDK 58) and open this link in it:

```
exp://u.expo.dev/4d27f846-777a-4bad-af73-c5276305c5c2?runtime-version=exposdk:58.0.0&channel-name=preview
```

- **Android:** Expo Go → *Enter URL manually* → paste the link. **iPhone:** scan a QR of the link with the Camera app.
- It always opens the latest published version and works without anyone's laptop running.
- It runs in **demo mode**: any email, any 6-digit code. Discover and Concierge show "Web app not connected" until the web app is deployed.

To run it from source or publish a new version, see [apps/mobile/README.md](apps/mobile/README.md).

## 🤝 Team rules

- **Change contracts only in `packages/shared`**, and update `docs/INTEGRATION.md` in the same pull request.
- **Never put secret keys in the mobile or web app.** The Supabase service-role key and LLM keys live on the server only. The apps get the Supabase anon key.
- **The AI agent only proposes actions** (`agent_actions` rows with status `pending`). Only the approve endpoint executes them.
- **Keep demo mode working** (`apps/mobile/lib/api/mock.ts`). It's the fallback for demos when the backend is down.
- **Work on a branch and open a pull request** into `main`. The team lead reviews and merges.
- Database changes go in a new file under `supabase/migrations/`. `0002_mobile_integration.sql` is a **proposal** and hasn't been applied yet.
