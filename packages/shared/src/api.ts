/**
 * HTTP + RPC contracts between the apps and the backend / agent.
 * Backend and AI teammates: implement these shapes; the apps consume them.
 */
import type { AgentActionRow, AgentActionType, UUID } from './db';

// ---------- Shared view models (what screens render) ----------
export interface SkillLevel { name: string; level: number }

export interface Profile {
  id: UUID;
  fullName: string;
  college: string | null;
  bio: string | null;
  avatarUrl: string | null;
  skills: SkillLevel[];
  /** 7 days (0 = Monday) x 3 slots (morning, afternoon, evening) */
  availability: boolean[][];
  teamCount: number;
}

export type MemberStatus = 'owner' | 'joined' | 'invited' | 'open';

export interface TeamMember {
  userId: UUID | null; // null for an open role
  fullName: string;
  role: string;
  status: MemberStatus;
}

export interface Team {
  id: UUID;
  name: string;
  projectTitle: string;
  domain: string | null;
  joinCode: string | null;
  joinCodeExpiresAt: string | null;
  members: TeamMember[];
  rolesNeeded: number;
}

/** One reason chip shown under a match ("React Native level 4"). */
export interface MatchReason { label: string; kind: 'skill' | 'availability' | 'history' }

export interface MatchCandidate {
  userId: UUID;
  fullName: string;
  college: string | null;
  score: number; // 0..1
  breakdown: { skills: number; availability: number; history: number };
  reasons: MatchReason[];
  suggestedRole?: string;
}

// ---------- POST /api/match ----------
export interface MatchRequest {
  projectId?: UUID;
  requiredSkills: string[];
  limit?: number;
}
export interface MatchResponse { candidates: MatchCandidate[] }

// ---------- POST /api/agent ----------
export interface AgentRequest {
  goal: string;
  conversationId?: string;
}
export interface AgentResponse {
  conversationId: string;
  message: string;
  steps: string[];
  roleSplit: { role: string; candidate: MatchCandidate | null }[];
  /** Every side-effect is proposed here and waits for approval. */
  actions: AgentActionRow<AgentActionPayload>[];
}

export type AgentActionPayload =
  | { kind: 'send_invite'; toUserId: UUID; teamId: UUID; role: string; message: string }
  | { kind: 'send_message'; toUserId: UUID; message: string }
  | { kind: 'create_team'; projectId: UUID; name: string };

// ---------- POST /api/actions/:id/approve  (and /reject) ----------
export interface ApproveRequest {
  /** Optional edited payload (user pressed Edit before Approve). */
  payload?: AgentActionPayload;
}
export interface ApproveResponse {
  id: UUID;
  type: AgentActionType;
  status: 'executed' | 'failed';
  error?: string;
}

// ---------- Supabase RPCs (see migration 0002) ----------
/** rpc('join_team', { p_code }) -> team id */
export interface JoinTeamArgs { p_code: string }
/** rpc('refresh_join_code', { p_team }) -> new code (valid 15 min) */
export interface RefreshJoinCodeArgs { p_team: UUID }

// ---------- Push notifications ----------
/** `data` field of every push the backend sends. */
export interface PushData {
  /** Web path to open in the WebView, e.g. "/concierge" or "/projects/123" */
  path?: string;
  /** Or a native screen */
  screen?: 'team' | 'profile';
  kind: 'invite' | 'invite_accepted' | 'action_pending' | 'team_joined';
}

export const DEEP_LINK_SCHEME = 'teamforge';
/** teamforge://join?code=ABCD1234 */
export const joinLink = (code: string) => `${DEEP_LINK_SCHEME}://join?code=${encodeURIComponent(code)}`;
