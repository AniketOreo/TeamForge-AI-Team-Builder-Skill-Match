-- 0003: explicit Data API grants.
-- Supabase projects created after 30 May 2026 (and all projects from 30 Oct 2026)
-- no longer grant table access to anon / authenticated / service_role automatically.
-- Grants decide WHICH operations a role may attempt; RLS (0002) decides WHICH ROWS.
-- anon gets nothing: every API call is made by a signed-in user or by the server.

-- Server (secret / service_role key): full access. RLS is bypassed, grants are not.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Signed-in users: read everything RLS lets them see ...
grant usage on schema public to authenticated;
grant select on all tables in schema public to authenticated;

-- ... and write only where 0002 has a write policy for them.
grant update on public.users to authenticated;
grant insert, update, delete on public.user_skills   to authenticated;
grant insert, update, delete on public.availability  to authenticated;
grant insert, update, delete on public.user_projects to authenticated;
grant insert, update, delete on public.projects      to authenticated;
grant insert, update, delete on public.push_tokens   to authenticated;
grant insert                 on public.messages      to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Functions used by the API and by RLS policies.
grant execute on function public.match_candidates(vector, int[], int, int[], uuid[], float, int) to authenticated;
grant execute on function public.is_team_member(uuid) to authenticated;

-- Tables added by later migrations stay reachable by the server without another grant file.
alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges for role postgres in schema public
  grant usage, select on sequences to service_role;
