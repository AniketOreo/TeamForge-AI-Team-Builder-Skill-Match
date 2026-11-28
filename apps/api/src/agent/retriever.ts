import { embedTexts } from '../lib/embeddings.js';
import { searchCandidates, type Candidate } from '../lib/matching.js';
import type { Db } from '../lib/supabase.js';
import type { TeamPlan } from './types.js';

const PER_SLOT = 6;

/** One embedding call for all slots, then one multi-pass SQL search per slot (in parallel). */
export async function retrieve(db: Db, plan: TeamPlan, exclude: string[]): Promise<Candidate[][]> {
  const texts = plan.slots.map((s) =>
    [`Role: ${s.role}`, `Skills: ${s.skillNames.join(', ') || 'any'}`, `Domain: ${plan.domain ?? 'any'}`].join('\n'),
  );
  const vectors = await embedTexts(texts);

  return Promise.all(
    plan.slots.map((slot, i) =>
      searchCandidates(db, {
        embedding: vectors.at(i) ?? null,
        skillIds: [...slot.mustHaveIds, ...slot.niceToHaveIds],
        minLevel: slot.minLevel,
        days: plan.days,
        exclude,
        want: PER_SLOT,
      }),
    ),
  );
}
