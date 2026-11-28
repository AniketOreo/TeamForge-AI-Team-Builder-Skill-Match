-- TeamForge AI – 0004: what the Expo shell (apps/mobile) needs from the database.
-- Merged from Aniket's proposed 0002_mobile_integration.sql. 0002_security_and_agent already
-- covers its RLS, is_team_member() and the agent_actions executed/failed lifecycle, so only
-- the QR join-code parts are new here.

-- ---------- QR join codes ----------
-- NULL = never expires (codes made when a team is created). refresh_join_code() issues
-- short-lived codes for the QR shown on the Team tab.
alter table teams add column if not exists join_code_expires_at timestamptz;

-- Join a team by scanning its QR code / typing its code. Returns the team id.
-- Codes are compared case-insensitively: the scanner upper-cases what it reads.
create or replace function public.join_team(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team uuid;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;

  select id into v_team
  from teams
  where upper(join_code) = upper(trim(p_code))
    and (join_code_expires_at is null or join_code_expires_at > now());

  if v_team is null then
    raise exception 'invalid or expired code';
  end if;

  insert into team_members (team_id, user_id, role)
  values (v_team, auth.uid(), 'Member')
  on conflict (team_id, user_id) do nothing;

  return v_team;
end;
$$;

-- Issue a fresh 8-character code valid for 15 minutes (team members only).
create or replace function public.refresh_join_code(p_team uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(substr(md5(gen_random_uuid()::text), 1, 8));
begin
  if not public.is_team_member(p_team) then
    raise exception 'not a member of this team';
  end if;
  update teams
     set join_code = v_code,
         join_code_expires_at = now() + interval '15 minutes'
   where id = p_team;
  return v_code;
end;
$$;

-- Supabase no longer grants functions/tables to API roles automatically (see 0003).
revoke execute on function public.join_team(text) from public, anon;
revoke execute on function public.refresh_join_code(uuid) from public, anon;
grant execute on function public.join_team(text) to authenticated, service_role;
grant execute on function public.refresh_join_code(uuid) to authenticated, service_role;
