-- TeamForge AI – initial schema
create extension if not exists vector;

create table users (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  bio text,
  avatar_url text,
  college text,
  push_token text,
  embedding vector(1536),
  created_at timestamptz default now()
);

create table skills (
  id serial primary key,
  name text unique not null
);

create table user_skills (
  user_id uuid references users(id) on delete cascade,
  skill_id int references skills(id) on delete cascade,
  level int check (level between 1 and 5),
  primary key (user_id, skill_id)
);

create table availability (
  id serial primary key,
  user_id uuid references users(id) on delete cascade,
  day_of_week int check (day_of_week between 0 and 6),
  start_time time,
  end_time time
);

create table projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references users(id) on delete cascade,
  title text not null,
  description text,
  domain text,
  required_skills int[] default '{}',
  embedding vector(1536),
  created_at timestamptz default now()
);

create table teams (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects(id) on delete cascade,
  name text,
  join_code text unique,          -- encoded in the QR
  created_at timestamptz default now()
);

create table team_members (
  team_id uuid references teams(id) on delete cascade,
  user_id uuid references users(id) on delete cascade,
  role text,
  joined_at timestamptz default now(),
  primary key (team_id, user_id)
);

create table messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid references users(id) on delete cascade,
  receiver_id uuid references users(id) on delete cascade,
  body text not null,
  created_at timestamptz default now()
);

-- AI actions waiting for the user's approval
create table agent_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  type text not null,              -- send_invite | send_message | create_team
  payload jsonb not null,
  reason text,                     -- the "why" shown to the user
  status text default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz default now()
);

-- Semantic candidate search
create or replace function match_users(query_embedding vector(1536), match_count int default 10)
returns table (id uuid, full_name text, similarity float)
language sql stable as $$
  select id, full_name, 1 - (embedding <=> query_embedding) as similarity
  from users
  where embedding is not null
  order by embedding <=> query_embedding
  limit match_count;
$$;

-- Row Level Security
alter table users enable row level security;
alter table agent_actions enable row level security;

create policy "profiles are viewable by all" on users for select using (true);
create policy "users edit own profile" on users for update using (auth.uid() = id);
create policy "users see own agent actions" on agent_actions for all using (auth.uid() = user_id);
