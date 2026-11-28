import type { TeamPlan } from './types.js';

// Pure functions only (no env, no network), so they are unit-tested and run with no AI key.

export type RawPlan = {
  teamName: string;
  domain: string | null;
  days: number[] | null;
  slots: { role: string; mustHave: string[]; niceToHave: string[]; minLevel: number | null }[];
  reasoning: string;
};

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
  pitcher: ['Pitching'],
  devops: ['DevOps'],
};


// Display names for the deterministic planner ("designer" and "design" are one role)
const ROLE_LABEL: Record<string, string> = {
  frontend: 'Frontend', backend: 'Backend', fullstack: 'Full-stack', mobile: 'Mobile', design: 'Designer',
  designer: 'Designer', pitch: 'Pitcher', presenter: 'Pitcher', pitcher: 'Pitcher', ml: 'ML engineer',
  ai: 'ML engineer', pm: 'Product manager', devops: 'DevOps',
};
const DOMAIN_WORDS: Record<string, string> = {
  fintech: 'fintech', finance: 'fintech', banking: 'fintech', payments: 'fintech', health: 'health',
  healthcare: 'health', medical: 'health', edtech: 'edtech', education: 'edtech', climate: 'climate',
  sustainability: 'climate', ecommerce: 'ecommerce', retail: 'ecommerce', gaming: 'gaming', game: 'gaming',
  agritech: 'agritech', agriculture: 'agritech', social: 'social', legal: 'legal', travel: 'travel',
};
const DAY_WORDS: Record<string, number> = {
  sun: 0, sunday: 0, sundays: 0, mon: 1, monday: 1, mondays: 1, tue: 2, tuesday: 2, tuesdays: 2, wed: 3,
  wednesday: 3, wednesdays: 3, thu: 4, thursday: 4, thursdays: 4, fri: 5, friday: 5, fridays: 5, sat: 6,
  saturday: 6, saturdays: 6,
};

export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9+#]/g, '');
export const MAX_SLOTS = 5;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const mentions = (text: string, name: string) =>
  new RegExp(`(^|[^a-z0-9+#])${escape(name.toLowerCase())}(?=$|[^a-z0-9+#])`).test(text);

/**
 * Keyword planner used when no LLM is configured or every provider failed.
 * Reads role words, catalogue skill names, days, domain and level hints straight from the text.
 */
export function deterministicPlan(query: string, catalog: { id: number; name: string }[]): RawPlan {
  const q = query.toLowerCase();
  const words = q.split(/[^a-z0-9+#]+/).filter(Boolean);
  const strong = /\b(strong|expert|senior|experienced|advanced)\b/.test(q);
  const slots: RawPlan['slots'] = [];
  const covered = new Set<string>();

  for (const w of words) {
    const label = ROLE_LABEL[w];
    if (!label || slots.some((s) => s.role === label)) continue;
    const skills = SYNONYMS[w] ?? [];
    skills.forEach((n) => covered.add(norm(n)));
    slots.push({ role: label, mustHave: skills, niceToHave: [], minLevel: strong ? 4 : null });
  }

  // Skill names typed directly ("React", "Flutter"); "React" inside "React Native" is not counted twice
  const named = catalog.filter((s) => mentions(q, s.name));
  for (const s of named) {
    const longer = named.filter((o) => o !== s && o.name.toLowerCase().includes(s.name.toLowerCase()));
    const rest = longer.reduce((text, o) => text.split(o.name.toLowerCase()).join(' '), q);
    const inLonger = longer.length > 0 && !mentions(rest, s.name);
    if (inLonger || covered.has(norm(s.name))) continue;
    covered.add(norm(s.name));
    slots.push({ role: `${s.name} developer`, mustHave: [s.name], niceToHave: [], minLevel: strong ? 4 : null });
  }

  const days = new Set<number>();
  if (/\bweekends?\b/.test(q)) [0, 6].forEach((d) => days.add(d));
  if (/\bweekdays?\b/.test(q)) [1, 2, 3, 4, 5].forEach((d) => days.add(d));
  for (const w of words) if (DAY_WORDS[w] !== undefined) days.add(DAY_WORDS[w]!);

  const domain = words.map((w) => DOMAIN_WORDS[w]).find(Boolean) ?? null;
  return {
    teamName: domain ? `${domain[0]!.toUpperCase()}${domain.slice(1)} squad` : 'New team',
    domain,
    days: days.size ? [...days].sort() : null,
    slots: slots.slice(0, MAX_SLOTS),
    reasoning: slots.length
      ? `Read from keywords (no AI model used): ${slots.map((s) => s.role).join(', ')}${days.size ? ', with a day filter' : ''}.`
      : 'No role or skill words found, so this looks for the closest profiles.',
  };
}

/** The LLM proposes; code decides. Unknown skills are dropped, numbers clamped, sizes capped. */
export function sanitize(raw: RawPlan, catalog: { id: number; name: string }[], source: TeamPlan['source']): TeamPlan {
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
    source,
  };
}
