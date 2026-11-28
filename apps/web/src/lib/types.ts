// Shapes returned by the TeamForge API (apps/api) and read from Supabase.

export type Candidate = {
  userId: string;
  name: string;
  avatarUrl: string | null;
  score: number;
  why: string;
  note?: string | null;
  foundBy: string;
  disagreement?: boolean;
};

export type TeamSlot = { role: string; pick: Candidate | null; alternates: Candidate[] };

export type ActionStatus = 'pending' | 'approved' | 'rejected' | 'executed' | 'failed';
export type ActionType = 'create_team' | 'send_invite' | 'send_message';

export type AgentAction = {
  id: string;
  type: ActionType;
  status: ActionStatus;
  reason: string | null;
  payload: Record<string, any>;
  depends_on: string | null;
  result?: Record<string, any> | null;
  error?: string | null;
  created_at?: string;
};

export type AgentResult = {
  runId: string;
  plan: { teamName: string; domain: string | null; days: number[] | null; reasoning: string; unknownSkills: string[] };
  team: TeamSlot[];
  actions: AgentAction[];
  llmReview: boolean;
  latencyMs: number;
};

export type MatchResult = {
  userId: string;
  name: string;
  avatarUrl: string | null;
  score: number;
  why: string;
  foundBy: string;
};

export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
