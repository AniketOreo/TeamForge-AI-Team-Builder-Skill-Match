# TeamForge AI 

> **Team Builder + Skill Match, with an agentic AI concierge.** A hybrid mobile app (native shell + WebView) that helps students find teammates, match skills to projects, and form teams with help from an AI agent. The user approves every action the agent takes.

Built for the **Microland Hackathon** – *Hybrid Mobile App* challenge (Problem Statement 1).

---

## 📌 Problem Statement

Students struggle to find the right teammates for hackathons and projects. Skills, availability and interests live in scattered chats and spreadsheets. **TeamForge AI** lets students:

- Create profiles and post their **skills and availability**
- **Browse projects** and get **matched** to them
- Ask an **AI concierge** things like *"Build my team for a fintech hack (need React + backend + pitch)"*. The agent finds matches, drafts intro messages, and suggests a role split and next steps.

---

## ✨ Features

### 📱 Native (Expo / React Native shell)
| Feature | Implementation |
|---|---|
| Biometric login | `expo-local-authentication` + `expo-secure-store` (unlocks the saved Supabase session) |
| Profile | Native screen with avatar, skills, availability |
| Theme (light/dark) | `useColorScheme` + NativeWind, synced into the WebView |
| Offline cache | TanStack Query persist + AsyncStorage / MMKV |
| Push notifications | `expo-notifications` (Expo Push → FCM/APNs) |
| QR to join a team | `react-native-qrcode-svg` (show) + `expo-camera` (scan) |

### 🌐 Web layer (Next.js, shown in the WebView)
- Project **feed** with **search and filters** (skills, domain, availability)
- **Project pages** with required roles and current members
- **Forms** for creating projects and editing skills
- **Dashboard** with match stats and team progress
- **AI concierge chat UI** with streaming responses and approval cards

### 🤖 Agentic AI (bounded)
- Takes a **goal + context** and completes 1–2 tasks using app tools:
  - `search_candidates` – vector + filter search over profiles
  - `score_match` – skill overlap + embedding similarity + availability fit
  - `draft_intro_message` – personalised outreach drafts
  - `suggest_role_split` – who does what, plus next steps
- **Trust & control**
  - Every suggestion shows **"why"** (e.g. *React 4/5 · free weekends · previous fintech project*)
  - Side-effect actions (send message, invite, create team) are saved as **pending actions**
  - Nothing is sent until the user clicks **Approve** (Approve / Edit / Reject)

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────┐
│        Expo Native Shell (React Native)      │
│  Biometric login · Profile · Theme · QR ·    │
│  Push notifications · Offline cache          │
│        ▲  postMessage bridge (token, theme)  │
│        ▼                                     │
│  ┌───────────────────────────────────────┐  │
│  │  WebView → Next.js Web App (Vercel)   │  │
│  │  Feed · Filters · Project pages ·     │  │
│  │  Dashboard · AI chat + approvals      │  │
│  └───────────────────────────────────────┘  │
└─────────────────────────────────────────────┘
                     │
        Next.js API routes / Supabase Edge Functions
                     │
          ┌──────────┴──────────┐
          ▼                     ▼
   LLM (tool calling)    Supabase
   + Embeddings          Postgres · pgvector · Auth
                         Realtime · Storage
```

---

## 🧰 Tech Stack

| Layer | Tech |
|---|---|
| Native shell | React Native, Expo, Expo Router, NativeWind, Reanimated, react-native-webview |
| Web | Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, lucide-react, Framer Motion |
| State / data | TanStack Query, React Hook Form, Zod |
| Charts | Recharts |
| Backend | Supabase (Postgres, Auth, Realtime, Storage, Edge Functions) |
| Matching | pgvector embeddings + skill-overlap scoring |
| AI | LLM with tool calling via Vercel AI SDK |
| Hosting | Vercel (web), Expo / EAS Build (mobile) |

**Why Postgres over NoSQL?** The data is relational (students ↔ skills ↔ projects ↔ teams). pgvector lets one query do semantic search *and* filters, and `jsonb` columns give NoSQL-style flexibility where it's needed (agent logs, chat history).

---

## 📂 Project Structure

```
TeamForge-AI-Team-Builder-Skill-Match/
├── apps/
│   ├── mobile/                 # Expo native shell
│   │   ├── app/                # Expo Router screens (login, profile, settings, qr)
│   │   ├── components/         # native UI components
│   │   ├── lib/                # bridge, biometrics, notifications, cache
│   │   ├── .env.example
│   │   └── README.md
│   └── web/                    # Next.js web app (rendered in WebView)
│       ├── app/                # feed, projects, dashboard, concierge
│       │   └── api/            # agent + matching + approval API routes
│       ├── components/         # shadcn/ui, match cards, approval cards
│       ├── lib/                # supabase client, agent tools, matching
│       ├── .env.example
│       └── README.md
├── supabase/
│   ├── migrations/
│   │   └── 0001_init.sql       # schema + pgvector + match_users() + RLS
│   └── seed.sql                # demo skills, profiles & projects
├── .gitignore
└── README.md
```

---

## 🗄️ Database Schema (core tables)

| Table | Purpose |
|---|---|
| `users` | Profile, bio, avatar, `embedding vector(1536)` |
| `skills` | Skill catalogue (React, Node, Pitching, …) |
| `user_skills` | user ↔ skill with proficiency level (1–5) |
| `availability` | Time slots / weekly availability |
| `projects` | Hackathon/project posts, domain, required skills |
| `teams`, `team_members` | Team formation and roles |
| `messages` | Intro messages and invites |
| `agent_actions` | Pending AI actions: `type`, `payload jsonb`, `reason`, `status` (pending/approved/rejected) |

---

## 🔁 Demo Flows

1. **Biometric login → Profile → Dashboard** (native features + theme toggle)
2. **Browse projects → filter → project page → join via QR** (web layer + native QR)
3. **AI concierge:** *"Build my team for a fintech hack (need React + backend + pitch)"*
   → top matches with "why" → drafted intro messages → suggested role split
   → **user approves** → invites sent → push notification to candidates

---

## ⚙️ Getting Started

### Prerequisites
- Node.js 20+
- Expo Go app on your phone (or an Android/iOS emulator)
- A Supabase project
- An LLM API key

### 1. Clone
```bash
git clone https://github.com/kaisen354/TeamForge-AI-Team-Builder-Skill-Match.git
cd TeamForge-AI-Team-Builder-Skill-Match
```

### 2. Environment variables

`apps/web/.env.local`
```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
LLM_API_KEY=your_llm_api_key
```

`apps/mobile/.env`
```env
EXPO_PUBLIC_SUPABASE_URL=your_supabase_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
EXPO_PUBLIC_WEB_URL=https://your-web-app.vercel.app
```

> ⚠️ Never put the LLM key or service-role key in the mobile app. They stay on the server only.

### 3. Database
```bash
# in the Supabase SQL editor or via the CLI
create extension if not exists vector;
# then run supabase/migrations/*.sql and supabase/seed.sql
```

### 4. Run the web app
```bash
cd apps/web
npm install
npm run dev
```

### 5. Run the mobile app
```bash
cd apps/mobile
npm install
npx expo start
```
Scan the QR code with Expo Go.

---

## 👥 Team & Responsibilities

| Area | Owner |
|---|---|
| Native shell (biometrics, QR, push, offline, theme bridge) | _TBD_ |
| Web UI (feed, filters, project pages, dashboard) | _TBD_ |
| Backend (Supabase schema, seed data, APIs) | _TBD_ |
| AI agent (tools, matching score, approval flow) | _TBD_ |

---

## ✅ Hackathon Checklist

- [ ] Supabase project + schema + pgvector
- [ ] Seed ~30 realistic student profiles and ~10 projects
- [ ] Expo shell with WebView + bridge
- [ ] Biometric login + secure session
- [ ] Light/dark theme synced across native & web
- [ ] Project feed with filters
- [ ] QR show/scan to join a team
- [ ] Push notifications on invite
- [ ] Offline cache for profile & feed
- [ ] AI concierge with tools + "why" explanations
- [ ] Approval cards before any send action
- [ ] Demo script rehearsed end-to-end

---

## 📄 License

MIT
