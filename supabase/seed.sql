-- TeamForge AI – demo seed data
insert into skills (name) values
  ('React'), ('React Native'), ('Next.js'), ('Node.js'), ('Python'),
  ('FastAPI'), ('PostgreSQL'), ('UI/UX'), ('Figma'), ('Pitching'),
  ('Machine Learning'), ('DevOps'), ('Blockchain'), ('Product Management')
on conflict (name) do nothing;

-- TODO: add ~30 demo student profiles and ~10 projects.
-- users.id must reference auth.users, so create demo accounts first
-- (Supabase dashboard → Authentication, or a seed script using the service-role key),
-- then insert profiles, user_skills, availability and projects here.
