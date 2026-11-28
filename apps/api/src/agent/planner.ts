import { generateText, Output } from 'ai';
import { z } from 'zod';
import { plannerModel } from '../lib/ai.js';
import type { TeamPlan } from './types.js';

// Kept free of min/max constraints: some providers' strict JSON modes reject them.
// Limits are enforced in sanitize() instead.
const planSchema = z.object({
  teamName: z.string(),
  domain: z.string().nullable(),
  days: z.array(z.number()).nullable(),
  slots: z.array(
    z.object({
      role: z.string(),
      mustHave: z.array(z.string()),
      niceToHave: z.array(z.string()),
      minLevel: z.number().nullable(),
    }),
  ),
  reasoning: z.string(),
});

// Words students use for roles → skills in your catalogue (edit to match seed.sql)
const SYNONYMS: Record<string, string[]> = {
  frontend: ['React', 'Next.js'],
  backend: ['Node.js', 'FastAPI', 'PostgreSQL'],
  fullstack: ['React', 'Node.js', 'PostgreSQL'],
  mobile: ['React Native'],
  design: ['UI/UX', 'Figma'],
  designer: ['UI/UX', 'Figma'],
  pitch: ['Pitching'],
  presenter: ['Pitching'],
  ml: ['Machine Learning', 'Python'],
  ai: ['Machine Learning', 'Python'],
  pm: ['Product Management'],
  devops: ['DevOps'],
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9+#]/g, '');
const MAX_SLOTS = 5;

export async function planTeam(query: string, catalog: { id: number; name: string }[]): Promise<TeamPlan> {
  const { output } = await generateText({
    model: plannerModel,
    maxRetries: 2,
    instructions: [
      'You turn a student\'s request for a hackathon/project team into a structured plan.',
      `Use at most ${MAX_SLOTS} slots, one per role the user needs (not counting the user).`,
      'Pick skill names ONLY from this list where possible:',
      catalog.map((s) => s.name).join(', '),
      'mustHave = skills the role cannot do without; niceToHave = helpful extras.',
      'minLevel = 1-5 if the user implies a level ("strong", "expert" = 4), else null.',
      'days = days the team must be free, 0=Sunday..6=Saturday ("weekends" = [0,6]), else null.',
      'domain = one lowercase word like fintech, health, edtech, or null.',
      'teamName = short and friendly. reasoning = one sentence on how you read the request.',
    ].join('\n'),
    prompt: `Request: """${query.slice(0, 1000)}"""`,
    output: Output.object({ schema: planSchema }),
  });
  return sanitize(output, catalog);
}

/** The LLM proposes; code decides. Unknown skills are dropped, numbers clamped, sizes capped. */
export function sanitize(raw: z.infer<typeof planSchema>, catalog: { id: number; name: string }[]): TeamPlan {
  const byName = new Map(catalog.map((s) => [norm(s.name), s]));
  const unknown = new Set<string>();

  const lookup = (name: string) => {
    const hit = byName.get(norm(name));
    if (hit) return [hit];
    // Try the whole word, then each word ("Backend Developer" → "backend")
    const words = [norm(name), ...name.toLowerCase().split(/\s+/).map(norm)];
    for (const w of words) {
      const syn = SYNONYMS[w];
      if (syn) return syn.map((n) => byName.get(norm(n))).filter((s) => s !== undefined);
    }
    return [];
  };

  const resolve = (names: string[], reportUnknown = true) => {
    const out = new Map<number, string>();
    for (const name of names) {
      const found = lookup(name);
      if (found.length === 0 && reportUnknown) unknown.add(name);
      for (const s of found) out.set(s.id, s.name);
    }
    return out;
  };

  const slots = raw.slots.slice(0, MAX_SLOTS).map((s) => {
    const must = resolve(s.mustHave);
    // The role name itself counts when it maps to skills ("Backend" → Node.js …)
    for (const [id, name] of resolve([s.role], false)) must.set(id, name);
    const nice = resolve(s.niceToHave);
    for (const id of must.keys()) nice.delete(id);
    const level = s.minLevel == null ? 3 : Math.min(5, Math.max(1, Math.round(s.minLevel)));
    return {
      role: s.role.trim().slice(0, 40) || 'Teammate',
      mustHaveIds: [...must.keys()],
      niceToHaveIds: [...nice.keys()],
      skillNames: [...must.values(), ...nice.values()],
      minLevel: level,
    };
  });

  const days = raw.days ? [...new Set(raw.days.map(Math.round).filter((d) => d >= 0 && d <= 6))] : null;

  return {
    teamName: raw.teamName.trim().slice(0, 60) || 'New team',
    domain: raw.domain?.trim().toLowerCase() || null,
    days: days && days.length > 0 ? days : null,
    slots: slots.length > 0 ? slots : [{ role: 'Teammate', mustHaveIds: [], niceToHaveIds: [], skillNames: [], minLevel: 1 }],
    reasoning: raw.reasoning.trim(),
    unknownSkills: [...unknown],
  };
}
