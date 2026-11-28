-- TeamForge AI – 0002: security, approval pipeline, matching
-- Run after 0001_init.sql:  supabase db push

------------------------------------------------------------
-- 1. Profiles: create one automatically on sign-up
------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

------------------------------------------------------------
-- 2. Push tokens move out of the public profile
--    (anyone who can read users could read every push token)
------------------------------------------------------------
create table push_tokens (
  user_id uuid primary key references users(id) on delete cascade,
  token text not null,
  updated_at timestamptz not null default now()
);
insert into push_tokens (user_id, token)
  select id, push_token from users where push_token is not null;
alter table users drop column push_token;

------------------------------------------------------------
-- 3. New tables
------------------------------------------------------------
-- Past projects, for why-lines like "previous fintech project"
create table user_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  title text not null,
  domain text,
  role text,
  created_at timestamptz not null default now()
);

-- One row per concierge request: the trace you debug and demo with
create table agent_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  query text not null,
  plan jsonb,
  trace jsonb not null default '[]'::jsonb,
  result jsonb,
  status text not null default 'running' check (status in ('running', 'done', 'failed')),
  error text,
  latency_ms int,
  created_at timestamptz not null default now()
);
create index agent_runs_user_idx on agent_runs (user_id, created_at desc);

-- Who created a team (the concierge user may not own the project)
alter table teams add column created_by uuid references users(id) on delete set null;

-- What send_invite actually writes
create table team_invites (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams(id) on delete cascade,
  inviter_id uuid not null references users(id) on delete cascade,
  invitee_id uuid not null references users(id) on delete cascade,
  role text,
  message text,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  unique (team_id, invitee_id)
);

------------------------------------------------------------
-- 4. agent_actions: full lifecycle
--    pending -> approved -> executed | failed,  or  pending -> rejected
------------------------------------------------------------
alter table agent_actions drop constraint agent_actions_status_check;
alter table agent_actions
  alter column status set not null,
  add constraint agent_actions_status_check
    check (status in ('pending', 'approved', 'rejected', 'executed', 'failed')),
  add constraint agent_actions_type_check
    check (type in ('create_team', 'send_invite', 'send_message')),
  add column run_id uuid references agent_runs(id) on delete set null,
  add column depends_on uuid references agent_actions(id) on delete set null,
  add column edited_payload jsonb,
  add column result jsonb,
  add column error text,
  add column decided_at timestamptz,
  add column executed_at timestamptz;
create index agent_actions_user_status_idx on agent_actions (user_id, status);

------------------------------------------------------------
-- 5. Vector indexes
------------------------------------------------------------
create index users_embedding_hnsw on users using hnsw (embedding vector_cosine_ops);
create index projects_embedding_hnsw on projects using hnsw (embedding vector_cosine_ops);

------------------------------------------------------------
-- 6. Candidate search: skills + level + availability + similarity
------------------------------------------------------------
create or replace function match_candidates(
  p_embedding vector(1536) default null,
  p_skill_ids int[] default '{}',
  p_min_level int default 1,
  p_days int[] default null,          -- 0 = Sunday … 6 = Saturday; null = any day
  p_exclude_ids uuid[] default '{}',
  p_min_coverage float default 0,     -- 1 = must have every skill
  p_limit int default 10
)
returns table (
  user_id uuid,
  full_name text,
  avatar_url text,
  similarity float,
  skill_coverage float,
  avg_level float,
  matched_skills jsonb,
  available_days int[],
  overlap_hours float,
  past_domains text[]
)
language sql
stable
set search_path = public, extensions
as $$
  with skill_match as (
    select us.user_id,
           count(*) as n_matched,
           avg(us.level)::float as avg_level,
           jsonb_agg(jsonb_build_object('skill', s.name, 'level', us.level)
                     order by us.level desc) as matched
    from user_skills us
    join skills s on s.id = us.skill_id
    where us.skill_id = any (p_skill_ids)
      and us.level >= p_min_level
    group by us.user_id
  ),
  avail as (
    select a.user_id,
           array_agg(distinct a.day_of_week) as all_days,
           coalesce(sum(extract(epoch from (a.end_time - a.start_time)) / 3600.0)
             filter (where p_days is null or a.day_of_week = any (p_days)), 0)::float as hours
    from availability a
    group by a.user_id
  ),
  past as (
    select up.user_id, array_agg(distinct up.domain) as domains
    from user_projects up
    where up.domain is not null
    group by up.user_id
  ),
  scored as (
    select u.id, u.full_name, u.avatar_url,
           case when p_embedding is null or u.embedding is null then 0
                else 1 - (u.embedding <=> p_embedding) end::float as sim,
           case when cardinality(p_skill_ids) = 0 then 1
                else coalesce(sm.n_matched, 0)::float / cardinality(p_skill_ids) end as coverage,
           coalesce(sm.avg_level, 0) as lvl,
           coalesce(sm.matched, '[]'::jsonb) as matched,
           coalesce(av.all_days, '{}') as days,
           coalesce(av.hours, 0) as hours,
           coalesce(p.domains, '{}') as domains
    from users u
    left join skill_match sm on sm.user_id = u.id
    left join avail av on av.user_id = u.id
    left join past p on p.user_id = u.id
    where u.id <> all (p_exclude_ids)
  )
  select id, full_name, avatar_url, sim, coverage, lvl, matched, days, hours, domains
  from scored
  where coverage >= p_min_coverage
    and (p_days is null or hours > 0)
  order by coverage desc, lvl desc, sim desc
  limit p_limit;
$$;

------------------------------------------------------------
-- 7. Row Level Security on every table
------------------------------------------------------------
-- Helper: avoids policies on teams/team_members referring to each other
create or replace function public.is_team_member(p_team uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from team_members where team_id = p_team and user_id = auth.uid());
$$;

alter table skills         enable row level security;
alter table user_skills    enable row level security;
alter table availability   enable row level security;
alter table projects       enable row level security;
alter table teams          enable row level security;
alter table team_members   enable row level security;
alter table messages       enable row level security;
alter table push_tokens    enable row level security;
alter table user_projects  enable row level security;
alter table agent_runs     enable row level security;
alter table team_invites   enable row level security;

-- users: readable by signed-in users only (was: everyone, including anon)
drop policy "profiles are viewable by all" on users;
create policy "signed-in users read profiles" on users for select to authenticated using (true);

-- agent_actions: read-only from the app. Rows are created and changed by the server only,
-- so nobody can insert or approve an action by talking to the database directly.
drop policy "users see own agent actions" on agent_actions;
create policy "read own agent actions" on agent_actions for select to authenticated
  using (auth.uid() = user_id);

-- Reference data
create policy "read skills" on skills for select to authenticated using (true);

-- Profile details: everyone signed in reads, owner writes
create policy "read user_skills" on user_skills for select to authenticated using (true);
create policy "own user_skills" on user_skills for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "read availability" on availability for select to authenticated using (true);
create policy "own availability" on availability for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "read user_projects" on user_projects for select to authenticated using (true);
create policy "own user_projects" on user_projects for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Projects: everyone signed in browses, owner edits
create policy "read projects" on projects for select to authenticated using (true);
create policy "own projects" on projects for all to authenticated
  using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

-- Teams: only members and the creator see them (join_code is secret: it is the QR)
create policy "members read teams" on teams for select to authenticated
  using (public.is_team_member(id) or created_by = auth.uid());
create policy "members read team_members" on team_members for select to authenticated
  using (public.is_team_member(team_id));

-- Messages: only sender and receiver
create policy "read own messages" on messages for select to authenticated
  using (auth.uid() in (sender_id, receiver_id));
create policy "send as yourself" on messages for insert to authenticated
  with check (auth.uid() = sender_id);

-- Private to the owner
create policy "own push token" on push_tokens for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "read own runs" on agent_runs for select to authenticated
  using (auth.uid() = user_id);
create policy "read own invites" on team_invites for select to authenticated
  using (auth.uid() in (inviter_id, invitee_id));

-- No insert/update policies on teams, team_members, team_invites, agent_runs:
-- those writes happen in API routes with the service-role key, after checks.
