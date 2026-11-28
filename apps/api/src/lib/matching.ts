import type { Db } from './supabase.js';

/** One row from the match_candidates SQL function, plus the pass that found it. */
export type Candidate = {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  similarity: number;
  skill_coverage: number;
  avg_level: number;
  matched_skills: { skill: string; level: number }[];
  available_days: number[];
  overlap_hours: number;
  past_domains: string[];
  pass: PassName;
};

export type SearchQuery = {
  embedding: number[] | string | null; // string = a vector read back from Postgres
  skillIds: number[];
  minLevel?: number;
  days: number[] | null; // 0 = Sun … 6 = Sat
  exclude: string[];
  want: number;
};

// Strict first, then loosen one thing at a time (DevMate's multi-pass idea, done in SQL).
const PASSES = [
  { name: 'strict', minCoverage: 1, strictLevel: true, useDays: true },
  { name: 'partial', minCoverage: 0.5, strictLevel: false, useDays: true },
  { name: 'any-time', minCoverage: 0.5, strictLevel: false, useDays: false },
  { name: 'closest', minCoverage: 0, strictLevel: false, useDays: false },
] as const;
export type PassName = (typeof PASSES)[number]['name'];

export async function searchCandidates(db: Db, q: SearchQuery): Promise<Candidate[]> {
  const found = new Map<string, Candidate>();
  for (const pass of PASSES) {
    if (found.size >= q.want) break;
    const { data, error } = await db.rpc('match_candidates', {
      p_embedding: q.embedding,
      p_skill_ids: q.skillIds,
      p_min_level: pass.strictLevel ? (q.minLevel ?? 3) : 1,
      p_days: pass.useDays ? q.days : null,
      p_exclude_ids: q.exclude,
      p_min_coverage: q.skillIds.length > 0 ? pass.minCoverage : 0,
      p_limit: q.want * 2,
    });
    if (error) throw new Error(`match_candidates: ${error.message}`);
    for (const row of (data ?? []) as Omit<Candidate, 'pass'>[]) {
      if (!found.has(row.user_id)) found.set(row.user_id, { ...row, pass: pass.name });
    }
  }
  return [...found.values()];
}

export type MatchContext = { domain: string | null; days: number[] | null; wantedHours?: number };

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Deterministic score, 0–1. Same inputs always give the same score,
 * so it is explainable and still works when the LLM is down.
 */
export function ruleScore(c: Candidate, ctx: MatchContext): number {
  const skill = c.skill_coverage * (0.5 + (0.5 * c.avg_level) / 5); // coverage, weighted by level
  const availability = Math.min(c.overlap_hours / (ctx.wantedHours ?? 6), 1);
  const similarity = Math.max(c.similarity, 0);
  const domain = ctx.domain && c.past_domains.some((d) => d.toLowerCase() === ctx.domain!.toLowerCase()) ? 1 : 0;
  return round2(0.4 * skill + 0.25 * availability + 0.2 * similarity + 0.15 * domain);
}

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "React 4/5 · free weekends · previous fintech project" — built from data, never from the LLM. */
export function whyLine(c: Candidate, ctx: MatchContext): string {
  const parts = c.matched_skills.slice(0, 2).map((s) => `${s.skill} ${s.level}/5`);

  const days = ctx.days ? c.available_days.filter((d) => ctx.days!.includes(d)) : c.available_days;
  if (days.includes(0) && days.includes(6)) parts.push('free weekends');
  else if (days.length > 0) parts.push(`free ${days.slice(0, 3).map((d) => DAY.at(d)).join('/')}`);

  if (ctx.domain && c.past_domains.some((d) => d.toLowerCase() === ctx.domain!.toLowerCase())) {
    parts.push(`previous ${ctx.domain} project`);
  }
  if (parts.length === 0) parts.push('closest profile match');
  return parts.join(' · ');
}
