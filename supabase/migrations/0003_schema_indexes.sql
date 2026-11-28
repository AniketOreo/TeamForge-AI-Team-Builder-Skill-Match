-- The user_skills primary key starts with user_id. Matching starts with skill_id.
create index user_skills_skill_idx on public.user_skills (skill_id, user_id);

-- Support project filters using array containment or overlap.
create index projects_required_skills_idx on public.projects using gin (required_skills);

-- Support the mobile profile's availability query and latest-team lookup.
create index availability_user_idx on public.availability (user_id);
create index team_members_user_joined_idx on public.team_members (user_id, joined_at desc);

-- A CHECK constraint alone permits NULL. Keep legacy rows of unknown status
-- out of the approval queue and require an explicit lifecycle state thereafter.
update public.agent_actions set status = 'failed' where status is null;
alter table public.agent_actions alter column status set not null;
