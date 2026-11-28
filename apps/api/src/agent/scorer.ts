import { generateText, Output } from 'ai';
import { z } from 'zod';
import { scorerModel } from '../lib/ai.js';
import { ruleScore, whyLine, type Candidate } from '../lib/matching.js';
import { admin } from '../lib/supabase.js';
import type { ScoredCandidate, SlotResult, TeamPlan } from './types.js';

const SHORTLIST = 4;
const RULE_WEIGHT = 0.6;
const LLM_WEIGHT = 0.4;
const DISAGREE = 0.25;

const reviewSchema = z.object({
  reviews: z.array(z.object({ slot: z.number(), userId: z.string(), fit: z.number(), note: z.string() })),
});

/**
 * Rule score for everyone, then ONE batched LLM call over the shortlist of every slot.
 * If the LLM fails, the rule score stands alone and the pipeline carries on.
 */
export async function score(query: string, plan: TeamPlan, found: Candidate[][]): Promise<{ results: SlotResult[]; llmUsed: boolean }> {
  const ctx = { domain: plan.domain, days: plan.days };
  const results: SlotResult[] = plan.slots.map((slot, i) => ({
    slot,
    candidates: (found.at(i) ?? [])
      .map((c): ScoredCandidate => {
        const r = ruleScore(c, ctx);
        return { ...c, ruleScore: r, llmScore: null, score: r, why: whyLine(c, ctx), note: null, disagreement: false };
      })
      .sort((a, b) => b.score - a.score),
  }));

  const shortlist = results.flatMap((r, slot) => r.candidates.slice(0, SHORTLIST).map((c) => ({ slot, c })));
  if (shortlist.length === 0) return { results, llmUsed: false };

  try {
    const ids = [...new Set(shortlist.map((s) => s.c.user_id))];
    const { data: bios } = await admin.from('users').select('id, bio').in('id', ids);
    const bioOf = new Map((bios ?? []).map((b: any) => [b.id, String(b.bio ?? '').slice(0, 240)]));

    const { output } = await generateText({
      model: scorerModel,
      maxRetries: 1,
      instructions:
        'You review teammate candidates for each role slot. For every candidate given, return fit 0-1 ' +
        '(how well they fill THAT slot for THIS request) and one short factual note (max 20 words) ' +
        'using only the data given. Do not invent skills or experience.',
      prompt: JSON.stringify({
        request: query,
        slots: plan.slots.map((s, i) => ({ slot: i, role: s.role, skills: s.skillNames })),
        candidates: shortlist.map(({ slot, c }) => ({
          slot,
          userId: c.user_id,
          name: c.full_name,
          skills: c.matched_skills,
          freeDays: c.available_days,
          pastDomains: c.past_domains,
          bio: bioOf.get(c.user_id) ?? '',
        })),
      }),
      output: Output.object({ schema: reviewSchema }),
    });

    for (const review of output.reviews) {
      const c = results.at(review.slot)?.candidates.find((x) => x.user_id === review.userId);
      if (!c) continue; // ignore anything the model made up
      const fit = Math.min(1, Math.max(0, review.fit));
      c.llmScore = fit;
      c.score = Math.round((RULE_WEIGHT * c.ruleScore + LLM_WEIGHT * fit) * 100) / 100;
      c.note = review.note.slice(0, 160);
      c.disagreement = Math.abs(fit - c.ruleScore) > DISAGREE;
    }
    for (const r of results) r.candidates.sort((a, b) => b.score - a.score);
    return { results, llmUsed: true };
  } catch (error) {
    console.warn('[scorer] LLM review failed, using rule scores only', error);
    return { results, llmUsed: false };
  }
}
