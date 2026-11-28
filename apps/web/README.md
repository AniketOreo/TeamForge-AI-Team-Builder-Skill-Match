# Web – Next.js app (rendered in the WebView)

The web layer of TeamForge AI: core workflows, forms, search/filters, dashboards and the AI concierge.

## Folders
| Folder | What goes here |
|---|---|
| `app/` | Pages: `feed`, `projects/[id]`, `projects/new`, `dashboard`, `concierge` |
| `app/api/` | `agent/route.ts` (LLM tool-calling loop), `match/route.ts`, `actions/[id]/approve/route.ts` |
| `components/` | shadcn/ui components, match cards, approval cards, filters |
| `lib/` | `supabase.ts`, `agent-tools.ts`, `matching.ts`, `bridge.ts` (receives token/theme from native) |

## Agent tools
- `search_candidates` – pgvector + filters
- `score_match` – skill overlap + similarity + availability
- `draft_intro_message`
- `suggest_role_split`
- `create_team` / `send_invite` – **only after user approval** (stored in `agent_actions`)

## Setup
```bash
npx create-next-app@latest . --ts --tailwind --app
npx shadcn@latest init
cp .env.example .env.local
npm run dev
```
