# API – Express + TypeScript

The TeamForge backend: matching, the AI concierge, and the approval pipeline.
The web app (in the WebView) calls it with the user's Supabase token:
`Authorization: Bearer <access_token>`.

**The core rule:** the AI never sends, invites or creates anything. `POST /agent` only
writes `agent_actions` rows with status `pending`. Only `POST /actions/:id/approve`
executes them, after re-checking ownership, status and the payload on the server.

## Setup
```bash
cd apps/api
npm install
cp .env.example .env              # fill in Supabase + LLM keys
npx supabase db push              # from the repo root: runs supabase/migrations
npm run seed                      # 30 demo students + 10 projects, with embeddings
npm run dev                       # http://localhost:8080/health
```
Needs Node.js 22+.

## Endpoints
All except `/health` need `Authorization: Bearer <supabase access token>`.

| Method | Path | Body | What it does |
|---|---|---|---|
| GET | `/health` | – | Liveness check |
| POST | `/match` | `{ projectId, days?, limit? }` | Students ranked for a project, with a why-line. No LLM. |
| POST | `/agent` | `{ message, projectId?, teamId? }` | Concierge: proposed team + pending approval cards |
| POST | `/actions/:id/approve` | `{ edits?: { message?, role?, name?, body? } }` | Executes one proposal |
| POST | `/actions/:id/reject` | – | Rejects one proposal |
| POST | `/invites/:id/accept` | – | Invitee joins the team |
| POST | `/invites/:id/decline` | – | Invitee declines |
| POST | `/teams/join` | `{ code }` | Join by QR code |
| POST | `/profile/embed` | – | Re-embed me after a profile edit |
| POST | `/projects/:id/embed` | – | Re-embed a project (owner only) |

Read-only data (profiles, projects, your pending `agent_actions`, invites, messages)
comes straight from Supabase in the app; RLS limits each user to what they may see.
Push tokens: the app upserts its Expo token into `push_tokens` itself.

## Folders
| Folder | What's in it |
|---|---|
| `src/agent/` | Concierge pipeline: `planner` → `retriever` → `scorer` → `assembler` → `proposer`, run by `run.ts` |
| `src/actions/` | Executors for approved actions (`create_team`, `send_invite`, `send_message`) |
| `src/routes/` | Express routers |
| `src/lib/` | Supabase clients, auth, AI provider wrapper, embeddings, matching, push |
| `scripts/` | `seed.ts`, `backfill-embeddings.ts` |

## Deploy (Cloud Run)
```bash
gcloud run deploy teamforge-api --source . --region asia-south1 --allow-unauthenticated
```
Set the same env vars as `.env` in the service (put the service-role and LLM keys in Secret Manager).
