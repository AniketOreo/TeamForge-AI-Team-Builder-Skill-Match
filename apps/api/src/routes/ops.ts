import { Router } from 'express';
import { aiConfig } from '../lib/ai.js';
import { eventStats } from '../lib/events.js';
import { admin } from '../lib/supabase.js';

export const opsRouter = Router();

const pct = (xs: number[], p: number) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))] : null);
const tally = (xs: (string | undefined)[]) => xs.reduce<Record<string, number>>((m, x) => ((m[x ?? 'unknown'] = (m[x ?? 'unknown'] ?? 0) + 1), m), {});

/** GET /agent-ops/summary → how the agent behaved for this user: provider mix, fallbacks, latency, approvals */
opsRouter.get('/summary', async (_req, res) => {
  const userId = res.locals.userId as string;
  const [runs, actions] = await Promise.all([
    admin.from('agent_runs').select('status, latency_ms, result, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(100),
    admin.from('agent_actions').select('status, type').eq('user_id', userId).limit(500),
  ]);
  const rows = (runs.data ?? []) as { status: string; latency_ms: number | null; result: any }[];
  const concierge = rows.filter((r) => r.result?.kind !== 'follow_up');
  const latencies = concierge.map((r) => r.latency_ms).filter((x): x is number => typeof x === 'number');
  const planner = tally(concierge.map((r) => r.result?.ai?.planner));
  const decided = (actions.data ?? []).filter((a: any) => a.status !== 'pending');
  const approved = decided.filter((a: any) => ['approved', 'executed'].includes(a.status)).length;

  res.json({
    success: true,
    data: {
      runs: { total: concierge.length, failed: concierge.filter((r) => r.status === 'failed').length, followUps: rows.length - concierge.length },
      latencyMs: { p50: pct(latencies, 0.5), p95: pct(latencies, 0.95) },
      providerMix: { planner, scorer: tally(concierge.map((r) => r.result?.ai?.scorer)) },
      deterministicShare: concierge.length ? (planner.deterministic ?? 0) / concierge.length : 0,
      actions: { byStatus: tally((actions.data ?? []).map((a: any) => a.status)), approvalRate: decided.length ? approved / decided.length : null },
      events: eventStats,
      ai: aiConfig(), // live process: chain, cooldowns, fallback counter
    },
  });
});
