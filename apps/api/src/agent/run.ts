import { HttpError } from '../lib/http.js';
import { admin, must, type Db } from '../lib/supabase.js';
import { assemble } from './assembler.js';
import { planTeam } from './planner.js';
import { propose } from './proposer.js';
import { retrieve } from './retriever.js';
import { score } from './scorer.js';
import type { TraceStep } from './types.js';

type Input = { userId: string; db: Db; message: string; projectId?: string; teamId?: string };

/**
 * The concierge: plan → retrieve → score → assemble → propose.
 * A fixed pipeline, not a free-running agent, so it is predictable, cheap (3 LLM calls)
 * and can never write anything except pending proposals.
 */
export async function runConcierge(input: Input) {
  const started = Date.now();
  const trace: TraceStep[] = [];
  const step = async <T>(name: string, fn: () => Promise<T>, detail: (r: T) => string): Promise<T> => {
    const t = Date.now();
    const result = await fn();
    trace.push({ step: name, ms: Date.now() - t, detail: detail(result) });
    return result;
  };

  // Check what the user pointed at before spending any LLM calls
  if (input.projectId) {
    const { data } = await input.db.from('projects').select('id').eq('id', input.projectId).maybeSingle();
    if (!data) throw new HttpError(404, 'Project not found');
  }
  const exclude = [input.userId];
  if (input.teamId) {
    const { data: members } = await admin.from('team_members').select('user_id').eq('team_id', input.teamId);
    if (!members?.some((m: any) => m.user_id === input.userId)) throw new HttpError(403, 'You are not on that team');
    exclude.push(...members.map((m: any) => m.user_id));
  }

  const run = must(
    await admin.from('agent_runs').insert({ user_id: input.userId, query: input.message }).select('id').single(),
    'start run',
  );

  try {
    const catalog = must(await admin.from('skills').select('id, name'), 'load skills') as { id: number; name: string }[];

    const plan = await step('plan', () => planTeam(input.message, catalog), (p) =>
      `${p.slots.length} slots: ${p.slots.map((s) => s.role).join(', ')}` +
      (p.unknownSkills.length ? `; unknown skills dropped: ${p.unknownSkills.join(', ')}` : ''),
    );
    const found = await step('retrieve', () => retrieve(input.db, plan, exclude), (f) =>
      f.map((c, i) => `${plan.slots.at(i)?.role}: ${c.length}`).join(', '),
    );
    const { results, llmUsed } = await step('score', () => score(input.message, plan, found), (s) =>
      s.llmUsed ? 'rules + LLM review' : 'rules only (LLM review unavailable)',
    );
    const picks = assemble(results);
    trace.push({ step: 'assemble', ms: 0, detail: `${picks.filter((p) => p.pick).length}/${picks.length} slots filled` });

    const actions = await step(
      'propose',
      () => propose({ userId: input.userId, runId: run.id, plan, picks, projectId: input.projectId ?? null, teamId: input.teamId ?? null }),
      (a) => `${a.length} actions waiting for approval`,
    );

    const result = {
      runId: run.id,
      plan: { teamName: plan.teamName, domain: plan.domain, days: plan.days, reasoning: plan.reasoning, unknownSkills: plan.unknownSkills },
      team: picks.map((p) => ({
        role: p.slot.role,
        pick: p.pick && slim(p.pick),
        alternates: p.alternates.map(slim),
      })),
      actions,
      llmReview: llmUsed,
      trace,
    };

    const latency = Date.now() - started;
    await admin.from('agent_runs').update({ status: 'done', plan, trace, result: { team: result.team }, latency_ms: latency }).eq('id', run.id);
    return { ...result, latencyMs: latency };
  } catch (error) {
    await admin
      .from('agent_runs')
      .update({ status: 'failed', trace, error: error instanceof Error ? error.message : String(error), latency_ms: Date.now() - started })
      .eq('id', run.id);
    throw error;
  }
}

function slim(c: import('./types.js').ScoredCandidate) {
  return {
    userId: c.user_id,
    name: c.full_name,
    avatarUrl: c.avatar_url,
    score: c.score,
    why: c.why,
    note: c.note,
    foundBy: c.pass,
    disagreement: c.disagreement,
  };
}
