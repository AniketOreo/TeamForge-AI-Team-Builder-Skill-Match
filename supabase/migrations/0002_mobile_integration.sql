-- TeamForge AI – 0002: what the mobile shell needs from the database
-- PROPOSED by the mobile side. Backend/DB owner: review, then apply with `supabase db push`.
--
-- 1. QR join codes that expire + RPCs to join / refresh them
-- 2. agent_actions can be marked executed (an approved action runs once)
-- 3. Row Level Security on the tables 0001 left open

-- ---------- 1. Join codes ----------
alter table teams add column if not exists join_code_expires_at timestamptz;

-- Is the current user a member of this team? (security definer avoids RLS recursion)
create or replace function is_team_member(p_team uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from team_members where team_id = p_team and user_id = auth.uid());
$$;

-- Join a team by scanning its QR code. Returns the team id.
create or replace function join_team(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_team uuid;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;

  select id into v_team
  from teams
  where join_code = upper(trim(p_code))
    and (join_code_expires_at is null or join_code_expires_at > now());

  if v_team is null then
    raise exception 'invalid or expired code';
  end if;

  insert into team_members (team_id, user_id)
  values (v_team, auth.uid())
  on conflict (team_id, user_id) do nothing;

  return v_team;
end;
$$;

-- Issue a fresh 8-character code valid for 15 minutes (members only).
create or replace function refresh_join_code(p_team uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_code text := upper(substr(md5(gen_random_uuid()::text), 1, 8));
begin
  if not is_team_member(p_team) then
    raise exception 'not a member of this team';
  end if;
  update teams
     set join_code = v_code,
         join_code_expires_at = now() + interval '15 minutes'
   where id = p_team;
  return v_code;
end;
$$;

grant execute on function join_team(text) to authenticated;
grant execute on function refresh_join_code(uuid) to authenticated;
grant execute on function is_team_member(uuid) to authenticated;

-- ---------- 2. agent_actions lifecycle ----------
alter table agent_actions drop constraint if exists agent_actions_status_check;
alter table agent_actions add constraint agent_actions_status_check
  check (status in ('pending', 'approved', 'rejected', 'executed', 'failed'));
alter table agent_actions add column if not exists executed_at timestamptz;

-- ---------- 3. Row Level Security ----------
alter table skills        enable row level security;
alter table user_skills   enable row level security;
alter table availability  enable row level security;
alter table projects      enable row level security;
alter table teams         enable row level security;
alter table team_members  enable row level security;
alter table messages      enable row level security;

create policy "users insert own profile" on users for insert with check (auth.uid() = id);

create policy "skills readable" on skills for select using (true);

create policy "user_skills readable" on user_skills for select using (true);
create policy "user_skills own" on user_skills for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "availability readable" on availability for select using (true);
create policy "availability own" on availability for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "projects readable" on projects for select using (true);
create policy "projects owner writes" on projects for all
  using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "teams visible to members or project owner" on teams for select
  using (is_team_member(id) or exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()));
create policy "teams created by project owner" on teams for insert
  with check (exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()));

create policy "members see their team" on team_members for select using (is_team_member(team_id));
create policy "members leave team" on team_members for delete using (auth.uid() = user_id);
-- Joining happens through join_team() (security definer), so no insert policy here.

create policy "messages participants read" on messages for select
  using (auth.uid() = sender_id or auth.uid() = receiver_id);
create policy "messages send as self" on messages for insert with check (auth.uid() = sender_id);
