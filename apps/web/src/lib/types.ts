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
  evidence?: Evidence[];
};

export type Evidence = { id: string; kind: 'skill' | 'availability' | 'history' | 'similarity'; text: string };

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
  options: TeamOption[];
  selected: OptionKey;
  actions: AgentAction[];
  llmReview: boolean;
  ai: { planner: string; scorer: string; drafts: string; embeddings: string; chain: string[] };
  latencyMs: number;
};

export type OptionKey = 'best' | 'available' | 'skills';

export type TeamOption = {
  key: OptionKey;
  label: string;
  optionScore: number;
  metrics: { coverage: number; strength: number; overlap: number; semantic: number; redundancy: number };
  summary: string;
  sameAs: OptionKey | null;
  team: TeamSlot[];
};

export type OptionSwitch = { selected: OptionKey; team: TeamSlot[]; actions: AgentAction[]; rejected: string[] };

export type MatchResult = {
  userId: string;
  name: string;
  avatarUrl: string | null;
  score: number;
  why: string;
  foundBy: string;
};

export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
