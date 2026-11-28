// Planner eval on evals/golden.json, per provider.  npm run eval
// Needs no database: it scores only the plan step (roles, days, domain), the part the LLM decides.
// Providers without a key are skipped; "none" always runs (deterministic planner).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

type Case = { query: string; roles: string[]; days: number[] | null; domain: string | null };
const golden: Case[] = JSON.parse(readFileSync(new URL('../evals/golden.json', import.meta.url), 'utf8'));
const CATALOG = ['React', 'React Native', 'Next.js', 'Node.js', 'FastAPI', 'PostgreSQL', 'UI/UX', 'Figma', 'Pitching', 'Python', 'Machine Learning', 'Flutter', 'Product Management', 'DevOps'].map((name, i) => ({ id: i + 1, name }));

if (process.env.EVAL_CHILD) {
  // The API's env schema wants Supabase settings; the planner never touches the database.
  process.env.SUPABASE_URL ??= 'http://eval.invalid';
  process.env.SUPABASE_ANON_KEY ??= 'eval';
  process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'eval';
  const { planTeam } = await import('../src/agent/planner.js');
  const out = [];
  for (const c of golden) {
    const t = Date.now();
    const plan = await planTeam(c.query, CATALOG);
    const got = plan.slots.map((s) => s.role.toLowerCase());
    const roleHit = c.roles.filter((r) => got.some((g) => g.includes(r.toLowerCase()))).length / c.roles.length;
    const sameDays = JSON.stringify([...(plan.days ?? [])].sort()) === JSON.stringify([...(c.days ?? [])].sort());
    out.push({ roleHit, sameDays, domain: (plan.domain ?? null) === c.domain, ms: Date.now() - t, source: plan.source });
  }
  console.log('EVAL_JSON' + JSON.stringify(out));
} else {
  const keys: Record<string, string | undefined> = { gemini: process.env.GEMINI_API_KEY, groq: process.env.GROQ_API_KEY, none: 'always' };
  const wanted = (process.env.EVAL_PROVIDERS ?? 'gemini,groq,none').split(',');
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
  const rows: string[][] = [];
  for (const p of wanted) {
    if (!keys[p]) {
      rows.push([p, 'skipped (no key)', '', '', '', '']);
      continue;
    }
    const env = { ...process.env, EVAL_CHILD: '1', LLM_PROVIDER: p, LLM_FALLBACK_PROVIDER: 'none' };
    const raw = execFileSync(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url)], { env, encoding: 'utf8' });
    const r = JSON.parse(raw.slice(raw.indexOf('EVAL_JSON') + 9)) as { roleHit: number; sameDays: boolean; domain: boolean; ms: number; source: string }[];
    const pc = (x: number) => `${Math.round(x * 100)}%`;
    rows.push([p, pc(avg(r.map((x) => x.roleHit))), pc(avg(r.map((x) => +x.sameDays))), pc(avg(r.map((x) => +x.domain))), `${Math.round(avg(r.map((x) => x.ms)))}`, `${r.filter((x) => x.source === 'deterministic').length}/${r.length}`]);
  }
  const head = ['provider', 'roles', 'days', 'domain', 'avg ms', 'fell back'];
  const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
  const line = (r: string[]) => r.map((c, i) => c.padEnd(w[i])).join(' | ');
  console.log(`Planner eval, ${golden.length} golden cases\n`);
  console.log(line(head));
  console.log(w.map((n) => '-'.repeat(n)).join('-|-'));
  rows.forEach((r) => console.log(line(r)));
}
