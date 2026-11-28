/**
 * Row types mirroring supabase/migrations. Keep in sync with the SQL.
 * (Backend: regenerate with `supabase gen types typescript` later if you prefer.)
 */

export type UUID = string;
export type ISODate = string;

export interface UserRow {
  id: UUID;
  full_name: string;
  bio: string | null;
  avatar_url: string | null;
  college: string | null;
  created_at: ISODate;
}

/** Expo push tokens, one per user. Kept out of `users` because every signed-in user can read `users`. */
export interface PushTokenRow {
  user_id: UUID;
  token: string;
  updated_at: ISODate;
}

export interface SkillRow { id: number; name: string }

export interface UserSkillRow { user_id: UUID; skill_id: number; level: 1 | 2 | 3 | 4 | 5 }

export interface AvailabilityRow {
  id: number;
  user_id: UUID;
  day_of_week: 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday
  start_time: string; // 'HH:MM:SS'
  end_time: string;
}

export interface ProjectRow {
  id: UUID;
  owner_id: UUID;
  title: string;
  description: string | null;
  domain: string | null;
  required_skills: number[];
  created_at: ISODate;
}

export interface TeamRow {
  id: UUID;
  project_id: UUID;
  name: string | null;
  join_code: string | null;
  join_code_expires_at: ISODate | null; // added in 0004
  created_at: ISODate;
}

export interface TeamMemberRow { team_id: UUID; user_id: UUID; role: string | null; joined_at: ISODate }

export type AgentActionType = 'send_invite' | 'send_message' | 'create_team';
export type AgentActionStatus = 'pending' | 'approved' | 'rejected' | 'executed' | 'failed';

export interface AgentActionRow<P = Record<string, unknown>> {
  id: UUID;
  user_id: UUID;
  type: AgentActionType;
  payload: P;
  reason: string | null;
  status: AgentActionStatus;
  executed_at: ISODate | null; // added in 0004
  created_at: ISODate;
}
