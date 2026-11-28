// Creates 30 demo students and 10 projects, then embeds them.  npm run seed
// Safe to re-run: existing demo accounts are reused, their details refreshed.
import { admin, check, must } from '../src/lib/supabase.js';
import { backfill } from './backfill-embeddings.js';

const PASSWORD = process.env.SEED_PASSWORD;
if (!PASSWORD || PASSWORD.length < 8) throw new Error('Set SEED_PASSWORD (8+ characters) in .env');

const SKILLS = ['React', 'React Native', 'Next.js', 'Node.js', 'Python', 'FastAPI', 'PostgreSQL', 'UI/UX', 'Figma',
  'Pitching', 'Machine Learning', 'DevOps', 'Blockchain', 'Product Management'];

const NAMES = ['Aarav Sharma', 'Diya Patel', 'Vihaan Reddy', 'Ananya Iyer', 'Arjun Nair', 'Ishita Gupta', 'Kabir Singh',
  'Meera Joshi', 'Rohan Das', 'Saanvi Menon', 'Aditya Rao', 'Kavya Pillai', 'Dev Malhotra', 'Riya Kapoor', 'Nikhil Verma',
  'Tara Bose', 'Yash Agarwal', 'Pooja Kulkarni', 'Siddharth Jain', 'Neha Chatterjee', 'Rahul Mehta', 'Aisha Khan',
  'Karan Bhatt', 'Sneha Hegde', 'Varun Chopra', 'Lakshmi Krishnan', 'Omar Siddiqui', 'Priya Banerjee', 'Manav Saxena', 'Zoya Ali'];

// Profiles: [skills with levels], free days, past project domain
const ARCHETYPES: { bio: string; skills: [string, number][]; days: number[]; domain: string | null }[] = [
  { bio: 'Frontend dev who loves clean UI.', skills: [['React', 4], ['Next.js', 3], ['Figma', 2]], days: [0, 6], domain: 'fintech' },
  { bio: 'Backend and databases, built two REST APIs.', skills: [['Node.js', 4], ['PostgreSQL', 4], ['DevOps', 2]], days: [6], domain: 'fintech' },
  { bio: 'Designer turning ideas into prototypes.', skills: [['UI/UX', 5], ['Figma', 5], ['Pitching', 3]], days: [0, 3], domain: 'edtech' },
  { bio: 'ML student, Kaggle regular.', skills: [['Python', 5], ['Machine Learning', 4], ['FastAPI', 3]], days: [2, 4, 6], domain: 'health' },
  { bio: 'Mobile apps with React Native.', skills: [['React Native', 4], ['React', 3], ['Node.js', 2]], days: [0, 6], domain: 'health' },
  { bio: 'Pitches and product thinking, won two hackathons.', skills: [['Pitching', 5], ['Product Management', 4], ['UI/UX', 2]], days: [5, 6], domain: 'fintech' },
  { bio: 'Full-stack generalist.', skills: [['React', 3], ['Node.js', 3], ['PostgreSQL', 3]], days: [1, 3, 5], domain: 'edtech' },
  { bio: 'Python backend and APIs.', skills: [['Python', 4], ['FastAPI', 4], ['PostgreSQL', 3]], days: [0], domain: null },
  { bio: 'Web3 tinkerer.', skills: [['Blockchain', 4], ['Node.js', 3], ['React', 2]], days: [6], domain: 'fintech' },
  { bio: 'Cloud and CI/CD, keeps demos alive.', skills: [['DevOps', 4], ['Node.js', 2], ['Python', 3]], days: [0, 6], domain: null },
];

const PROJECTS: { title: string; domain: string; skills: string[]; description: string }[] = [
  { title: 'SplitSmart', domain: 'fintech', skills: ['React', 'Node.js', 'Pitching'], description: 'Bill splitting with UPI reminders.' },
  { title: 'MediQueue', domain: 'health', skills: ['React Native', 'FastAPI'], description: 'Hospital OPD queue tracker.' },
  { title: 'StudyBuddy', domain: 'edtech', skills: ['Next.js', 'UI/UX'], description: 'Peer study rooms with spaced repetition.' },
  { title: 'CropCheck', domain: 'agritech', skills: ['Python', 'Machine Learning'], description: 'Leaf photo disease detection.' },
  { title: 'ChainReceipts', domain: 'fintech', skills: ['Blockchain', 'React'], description: 'Tamper-proof digital receipts.' },
  { title: 'CampusEats', domain: 'food', skills: ['React Native', 'Node.js', 'PostgreSQL'], description: 'Pre-order from the canteen.' },
  { title: 'FitStreak', domain: 'health', skills: ['React', 'Figma'], description: 'Habit streaks with friends.' },
  { title: 'LabBook', domain: 'edtech', skills: ['Node.js', 'PostgreSQL', 'DevOps'], description: 'Shared lab equipment booking.' },
  { title: 'PitchPerfect', domain: 'edtech', skills: ['Pitching', 'Machine Learning'], description: 'AI feedback on pitch videos.' },
  { title: 'GreenRoute', domain: 'climate', skills: ['Python', 'React'], description: 'Lowest-carbon commute planner.' },
];

const emailOf = (name: string) => `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@demo.teamforge.app`;

async function main() {
  check(await admin.from('skills').upsert(SKILLS.map((name) => ({ name })), { onConflict: 'name', ignoreDuplicates: true }), 'skills');
  const skillId = new Map((must(await admin.from('skills').select('id, name'), 'skills') as any[]).map((s) => [s.name, s.id]));

  const existing = new Map<string, string>();
  const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 });
  for (const u of list?.users ?? []) if (u.email) existing.set(u.email, u.id);

  const ids: string[] = [];
  for (const [i, name] of NAMES.entries()) {
    const email = emailOf(name);
    let id = existing.get(email);
    if (!id) {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password: PASSWORD,
        email_confirm: true,
        user_metadata: { full_name: name },
      });
      if (error) throw new Error(`create ${email}: ${error.message}`);
      id = data.user.id; // the on_auth_user_created trigger made the profile row
    }
    ids.push(id);

    const a = ARCHETYPES[i % ARCHETYPES.length]!;
    const bump = i >= 20 ? -1 : 0; // a third of students are a level lower, for variety
    check(await admin.from('users').update({ full_name: name, bio: a.bio, college: 'Demo Institute of Technology', embedding: null }).eq('id', id), 'profile');
    check(await admin.from('user_skills').delete().eq('user_id', id), 'clear skills');
    check(
      await admin.from('user_skills').insert(a.skills.map(([s, lvl]) => ({ user_id: id, skill_id: skillId.get(s), level: Math.max(1, lvl + bump) }))),
      'skills',
    );
    check(await admin.from('availability').delete().eq('user_id', id), 'clear availability');
    check(
      await admin.from('availability').insert(a.days.map((d) => ({ user_id: id, day_of_week: d, start_time: '10:00', end_time: '17:00' }))),
      'availability',
    );
    check(await admin.from('user_projects').delete().eq('user_id', id), 'clear past projects');
    if (a.domain) {
      check(await admin.from('user_projects').insert({ user_id: id, title: `${a.domain} side project`, domain: a.domain, role: a.skills[0]![0] }), 'past project');
    }
  }
  console.log(`[seed] ${ids.length} students ready`);

  for (const [i, p] of PROJECTS.entries()) {
    const owner = ids[i * 3]!;
    const { data: found } = await admin.from('projects').select('id').eq('title', p.title).eq('owner_id', owner).maybeSingle();
    const row = { owner_id: owner, title: p.title, domain: p.domain, description: p.description, required_skills: p.skills.map((s) => skillId.get(s)), embedding: null };
    if (found) check(await admin.from('projects').update(row).eq('id', found.id), 'project');
    else check(await admin.from('projects').insert(row), 'project');
  }
  console.log(`[seed] ${PROJECTS.length} projects ready`);

  await backfill();
  console.log(`[seed] done. Sign in as ${emailOf(NAMES[0]!)} with SEED_PASSWORD.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
