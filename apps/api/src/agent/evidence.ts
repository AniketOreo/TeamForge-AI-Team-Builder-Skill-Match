import type { Candidate, MatchContext } from '../lib/matching.js';
import type { Evidence } from './types.js';

// Pure: builds citable facts from database rows and checks AI text against them.

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Facts about one candidate, numbered from `start` (E1, E2 …). Never comes from the LLM. */
export function buildEvidence(c: Candidate, ctx: MatchContext, start: number): Evidence[] {
  const facts: Omit<Evidence, 'id'>[] = c.matched_skills.map((s) => ({ kind: 'skill', text: `${s.skill} ${s.level}/5` }));
  const days = ctx.days ? c.available_days.filter((d) => ctx.days!.includes(d)) : c.available_days;
  if (days.length > 0) facts.push({ kind: 'availability', text: `free ${days.map((d) => DAY.at(d)).join('/')}` });
  if (c.overlap_hours > 0) facts.push({ kind: 'availability', text: `${c.overlap_hours}h weekly overlap` });
  for (const d of new Set(c.past_domains)) facts.push({ kind: 'history', text: `past ${d} project` });
  if (c.similarity > 0.5) facts.push({ kind: 'similarity', text: `profile ${Math.round(c.similarity * 100)}% similar to the role` });
  return facts.map((f, i) => ({ ...f, id: `E${start + i}` }));
}

const CITE = /\[(E\d+)\]/g;

/**
 * The citation verifier: an AI note must cite at least one [E#] and every cited id must belong
 * to THIS candidate. Anything else is dropped, so the UI never shows an unsupported claim.
 */
export function verifyNote(note: string, evidence: Evidence[]): string | null {
  const own = new Set(evidence.map((e) => e.id));
  const cited = [...note.matchAll(CITE)].map((m) => m[1]!);
  if (cited.length === 0 || cited.some((id) => !own.has(id))) return null;
  return note.trim().slice(0, 200);
}
