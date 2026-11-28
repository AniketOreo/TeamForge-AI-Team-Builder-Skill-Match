import { HttpError } from '../lib/http.js';
import { admin, type Db } from '../lib/supabase.js';
import { namesToRemove } from './refineParse.js';
import type { StoredRun } from './replacement.js';
import { runConcierge } from './run.js';

/**
 * Refine a finished run in plain words: "swap Asha for someone free on weekends".
 * People named with swap/replace/remove are excluded, the rest of the instruction is added
 * to the original goal, and the concierge graph runs again. The old run's pending cards are
 * withdrawn so the user never sees two competing sets of invites.
 */
export async function refineRun(userId: string, db: Db, runId: string, instruction: string) {
  const { data: run } = await admin.from('agent_runs').select('user_id, query, result').eq('id', runId).maybeSingle();
  if (!run || run.user_id !== userId) throw new HttpError(404, 'Run not found');
  const result = (run.result ?? {}) as StoredRun & { projectId?: string; teamId?: string };
  const team = result.options?.find((o) => o.key === result.selected)?.team ?? result.team ?? [];
  const people = team.flatMap((s) => (s.pick ? [s.pick] : []));
  const removed = namesToRemove(instruction, people);

  const { data: acts } = await admin.from('agent_actions').select('id, type, status, result').eq('run_id', runId);
  const madeTeam = acts?.find((a: any) => a.type === 'create_team' && a.status === 'executed')?.result?.teamId as string | undefined;
  const pending = (acts ?? []).filter((a: any) => a.status === 'pending').map((a: any) => a.id);

  const next = await runConcierge({
    userId,
    db,
    message: `${run.query}. ${instruction}`.slice(0, 1000),
    projectId: result.projectId,
    teamId: madeTeam ?? result.teamId,
    exclude: removed,
  });
  // Withdraw the old cards only once the new run succeeded
  if (pending.length) {
    await admin.from('agent_actions').update({ status: 'rejected', decided_at: new Date().toISOString() }).in('id', pending).eq('user_id', userId);
  }
  return { ...next, refinedFrom: runId, removed: people.filter((p) => removed.includes(p.userId)).map((p) => p.name), withdrawn: pending };
}
