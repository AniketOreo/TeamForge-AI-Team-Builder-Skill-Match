import { aiConfig, embeddingProvider } from '../lib/ai.js';
import { HttpError } from '../lib/http.js';
import { admin, must, type Db } from '../lib/supabase.js';
import { guardInput } from './guard.js';
import { buildOptions, recommend, sameTeam } from './options.js';
import { planTeam } from './planner.js';
import { propose } from './proposer.js';
import { retrieve } from './retriever.js';
import { score } from './scorer.js';
import type { Member, OptionKey, ScoredCandidate, TeamOption, TeamPick, TeamPlan, TraceStep } from './types.js';

type Input = { userId: string; db: Db; message: string; projectId?: string; teamId?: string; exclude?: string[] };

/**
 * The concierge: guard → plan → retrieve → score → compose 3 options → select → draft → propose.
 * A fixed graph, not a free-running agent: predictable, cheap (≤3 LLM calls), works with no
 * AI key at all, and can never write anything except pending proposals.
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
  const exclude = [input.userId, ...(input.exclude ?? [])];
  if (input.teamId) {
    const { data: members } = await admin.from('team_members').select('user_id').eq('team_id', input.teamId);
    if (!members?.some((m: any) => m.user_id === input.userId)) throw new HttpError(403, 'You are not on that team');
    exclude.push(...members.map((m: any) => m.user_id));
  }

  const guard = guardInput(input.message);
  trace.push({
    step: 'guard',
    ms: 0,
    detail: guard.flagged ? 'instruction-like text found; treated as data' : guard.redacted ? 'contact details removed' : 'clean',
  });

  const run = must(
    await admin.from('agent_runs').insert({ user_id: input.userId, query: guard.cleaned }).select('id').single(),
    'start run',
  );

  try {
    const catalog = must(await admin.from('skills').select('id, name'), 'load skills') as { id: number; name: string }[];

    const plan = await step('plan', () => planTeam(guard.cleaned, catalog), (p) =>
      `${p.source}: ${p.slots.length} slots: ${p.slots.map((s) => s.role).join(', ')}` +
      (p.unknownSkills.length ? `; unknown skills dropped: ${p.unknownSkills.join(', ')}` : ''),
    );
    const found = await step('retrieve', () => retrieve(input.db, plan, exclude), (f) =>
      `embeddings: ${embeddingProvider}; ` + f.map((c, i) => `${plan.slots.at(i)?.role}: ${c.length}`).join(', '),
    );
    const scored = await step('score', () => score(guard.cleaned, plan, found), (s) =>
      s.llmUsed ? `rules + ${s.source} review${s.droppedNotes ? `; ${s.droppedNotes} uncited notes dropped` : ''}` : 'rules only (LLM review unavailable)',
    );

    const options = buildOptions(scored.results);
    const chosen = recommend(options);
    trace.push({
      step: 'compose',
      ms: 0,
      detail: options.map((o) => `${o.label} ${o.optionScore}`).join(', ') + `; selected ${chosen.label}`,
    });

    const { actions, draftSource } = await step(
      'propose',
      () =>
        propose({
          userId: input.userId,
          runId: run.id,
          plan,
          members: membersOf(chosen.picks),
          projectId: input.projectId ?? null,
          teamId: input.teamId ?? null,
        }),
      (a) => `${a.actions.length} actions waiting for approval; drafts: ${a.draftSource}`,
    );

    const slimOptions = options.map((o, i) => slimOption(o, options.slice(0, i).find((p) => sameTeam(p.picks, o.picks))?.key ?? null));
    const result = {
      runId: run.id,
      plan: { teamName: plan.teamName, domain: plan.domain, days: plan.days, reasoning: plan.reasoning, unknownSkills: plan.unknownSkills },
      team: slimTeam(chosen.picks),
      options: slimOptions,
      selected: chosen.key,
      actions,
      llmReview: scored.llmUsed,
      ai: { planner: plan.source, scorer: scored.source, drafts: draftSource, embeddings: embeddingProvider, chain: aiConfig().chain },
      trace,
    };

    const latency = Date.now() - started;
    await admin
      .from('agent_runs')
      .update({
        status: 'done',
        plan,
        trace,
        result: { team: result.team, options: slimOptions, selected: chosen.key, projectId: input.projectId ?? null, teamId: input.teamId ?? null, ai: result.ai },
        latency_ms: latency,
      })
      .eq('id', run.id);
    return { ...result, latencyMs: latency };
  } catch (error) {
    await admin
      .from('agent_runs')
      .update({ status: 'failed', trace, error: error instanceof Error ? error.message : String(error), latency_ms: Date.now() - started })
      .eq('id', run.id);
    throw error;
  }
}

/**
 * Switch a run to another of its 3 options: pending invites of the run are rejected and new
 * pending invites are proposed for the chosen option. Still nothing is sent until approved.
 */
export async function chooseOption(userId: string, runId: string, key: OptionKey) {
  const { data: run } = await admin.from('agent_runs').select('id, user_id, plan, result').eq('id', runId).eq('user_id', userId).maybeSingle();
  if (!run?.result?.options) throw new HttpError(404, 'Run not found');
  const option = (run.result.options as ReturnType<typeof slimOption>[]).find((o) => o.key === key);
  if (!option) throw new HttpError(404, 'Option not found');
  if (run.result.selected === key) throw new HttpError(409, 'That option is already selected');

  const { data: existing } = await admin.from('agent_actions').select('id, type, status').eq('run_id', runId).eq('user_id', userId);
  const rows = existing ?? [];
  if (rows.some((a: any) => a.type === 'send_invite' && ['approved', 'executed'].includes(a.status))) {
    throw new HttpError(409, 'Invites from this suggestion were already sent');
  }

  const rejected = rows.filter((a: any) => a.type === 'send_invite' && a.status === 'pending').map((a: any) => a.id);
  if (rejected.length > 0) {
    await admin.from('agent_actions').update({ status: 'rejected', decided_at: new Date().toISOString() }).in('id', rejected).eq('status', 'pending');
  }
  const parent = rows.find((a: any) => a.type === 'create_team' && a.status !== 'rejected' && a.status !== 'failed');

  const members: Member[] = option.team.filter((t) => t.pick).map((t) => ({ role: t.role, userId: t.pick!.userId, name: t.pick!.name, why: t.pick!.why }));
  const { actions } = await propose({
    userId,
    runId,
    plan: run.plan as TeamPlan,
    members,
    projectId: run.result.projectId ?? null,
    teamId: run.result.teamId ?? null,
    parentId: parent?.id ?? null,
  });
  await admin.from('agent_runs').update({ result: { ...run.result, selected: key, team: option.team } }).eq('id', runId);
  return { selected: key, team: option.team, actions, rejected };
}

function membersOf(picks: TeamPick[]): Member[] {
  return picks.filter((p) => p.pick).map((p) => ({ role: p.slot.role, userId: p.pick!.user_id, name: p.pick!.full_name, why: p.pick!.why }));
}

function slimTeam(picks: TeamPick[]) {
  return picks.map((p) => ({ role: p.slot.role, pick: p.pick && slim(p.pick), alternates: p.alternates.map(slim) }));
}

function slimOption(o: TeamOption, sameAs: OptionKey | null) {
  return { key: o.key, label: o.label, optionScore: o.optionScore, metrics: o.metrics, summary: o.summary, sameAs, team: slimTeam(o.picks) };
}

function slim(c: ScoredCandidate) {
  return {
    userId: c.user_id,
    name: c.full_name,
    avatarUrl: c.avatar_url,
    score: c.score,
    why: c.why,
    note: c.note,
    foundBy: c.pass,
    disagreement: c.disagreement,
    evidence: c.evidence,
  };
}
