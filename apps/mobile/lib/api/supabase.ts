import type { MemberStatus, Profile, Team, TeamMember } from '@teamforge/shared';
import { supabase } from '../supabase';
import type { MobileApi } from './types';

function client() {
  if (!supabase) throw new Error('Supabase is not configured');
  return supabase;
}

async function myId(): Promise<string> {
  const { data } = await client().auth.getUser();
  if (!data.user) throw new Error('Not signed in');
  return data.user.id;
}

/** availability rows -> 7 days (Mon..Sun) x [morning, afternoon, evening] */
function toGrid(rows: { day_of_week: number; start_time: string; end_time: string }[]): boolean[][] {
  const grid = Array.from({ length: 7 }, () => [false, false, false]);
  const bands: [number, number][] = [[6, 12], [12, 17], [17, 23]];
  for (const r of rows) {
    const day = (r.day_of_week + 6) % 7; // DB: 0 = Sunday -> UI: 0 = Monday
    const start = Number(r.start_time.slice(0, 2));
    const end = Number(r.end_time.slice(0, 2));
    bands.forEach(([a, b], i) => {
      if (start < b && end > a) grid[day][i] = true;
    });
  }
  return grid;
}

export const supabaseApi: MobileApi = {
  async getMyProfile(): Promise<Profile> {
    const db = client();
    const id = await myId();
    const [user, skills, avail, teams] = await Promise.all([
      db.from('users').select('id, full_name, college, bio, avatar_url').eq('id', id).single(),
      db.from('user_skills').select('level, skills(name)').eq('user_id', id),
      db.from('availability').select('day_of_week, start_time, end_time').eq('user_id', id),
      db.from('team_members').select('team_id', { count: 'exact', head: true }).eq('user_id', id),
    ]);
    if (user.error) throw user.error;
    return {
      id,
      fullName: user.data.full_name,
      college: user.data.college,
      bio: user.data.bio,
      avatarUrl: user.data.avatar_url,
      skills: (skills.data ?? [])
        .map((s: any) => ({ name: (Array.isArray(s.skills) ? s.skills[0]?.name : s.skills?.name) ?? '?', level: s.level }))
        .sort((a, b) => b.level - a.level),
      availability: toGrid(avail.data ?? []),
      teamCount: teams.count ?? 0,
    };
  },

  async getMyTeam(): Promise<Team | null> {
    const db = client();
    const id = await myId();
    const mine = await db
      .from('team_members')
      .select('team_id, joined_at')
      .eq('user_id', id)
      .order('joined_at', { ascending: false })
      .limit(1);
    if (mine.error) throw mine.error;
    const teamId = mine.data?.[0]?.team_id;
    if (!teamId) return null;

    const t = await db
      .from('teams')
      .select('id, name, created_by, join_code, join_code_expires_at, projects(title, domain, owner_id), team_members(user_id, role, users(full_name))')
      .eq('id', teamId)
      .single();
    if (t.error) throw t.error;

    const row: any = t.data;
    const project = Array.isArray(row.projects) ? row.projects[0] : row.projects;
    const ownerId: string | undefined = row.created_by ?? project?.owner_id; // agent-made teams may have no project
    const members: TeamMember[] = (row.team_members ?? []).map((m: any) => {
      const u = Array.isArray(m.users) ? m.users[0] : m.users;
      const status: MemberStatus = m.user_id === ownerId ? 'owner' : 'joined';
      return {
        userId: m.user_id,
        fullName: m.user_id === id ? `${u?.full_name ?? 'You'} (you)` : u?.full_name ?? 'Member',
        role: m.role ?? 'Member',
        status,
      };
    });
    // Invites sent from this team that are still waiting (RLS: the inviter and invitee can read them)
    const inv = await db
      .from('team_invites')
      .select('invitee_id, role, users!team_invites_invitee_id_fkey(full_name)')
      .eq('team_id', teamId)
      .eq('status', 'pending');
    for (const i of (inv.data ?? []) as any[]) {
      const u = Array.isArray(i.users) ? i.users[0] : i.users;
      members.push({ userId: i.invitee_id, fullName: u?.full_name ?? 'Invited', role: i.role ?? 'Member', status: 'invited' });
    }
    return {
      id: row.id,
      name: row.name ?? project?.title ?? 'My team',
      projectTitle: project?.title ?? '',
      domain: project?.domain ?? null,
      joinCode: row.join_code,
      joinCodeExpiresAt: row.join_code_expires_at,
      rolesNeeded: Math.max(members.length, 4),
      members,
    };
  },

  async refreshJoinCode(teamId) {
    const { data, error } = await client().rpc('refresh_join_code', { p_team: teamId });
    if (error) throw error;
    return { code: data as string, expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString() };
  },

  async joinTeam(code) {
    const { data, error } = await client().rpc('join_team', { p_code: code });
    if (error) throw new Error(error.message.includes('expired') ? 'This code has expired. Ask for a new one.' : error.message);
    return data as string;
  },

  async savePushToken(token) {
    const id = await myId();
    // Tokens live in their own table so other users can't read them (users rows are visible to everyone signed in)
    const { error } = await client().from('push_tokens').upsert({ user_id: id, token, updated_at: new Date().toISOString() });
    if (error) throw error;
  },
};
