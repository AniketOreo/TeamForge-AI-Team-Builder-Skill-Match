import { useState } from 'react';
import { apiGet, errorText } from '../lib/api';

type Summary = {
  runs: { total: number; failed: number; followUps: number };
  latencyMs: { p50: number | null; p95: number | null };
  providerMix: { planner: Record<string, number>; scorer: Record<string, number> };
  deterministicShare: number;
  actions: { byStatus: Record<string, number>; approvalRate: number | null };
  ai: { chain: string[]; embeddings: string; coolingDown: string[]; stats: { fallbacks: number; lastError: string | null } };
};

const pc = (x: number | null) => (x == null ? '–' : `${Math.round(x * 100)}%`);
const mix = (m: Record<string, number>) => Object.entries(m).map(([k, v]) => `${k} ${v}`).join(' · ') || '–';

/** Agent Ops: how the concierge behaved (provider mix, fallbacks, latency, approvals). Loads when opened. */
export function AgentOps() {
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => apiGet<Summary>('/agent-ops/summary').then(setData, (e) => setError(errorText(e)));

  return (
    <details className="mt-8 rounded-2xl border-[1.5px] border-line bg-card px-4 py-3" onToggle={(e) => (e.currentTarget as HTMLDetailsElement).open && !data && load()}>
      <summary className="cursor-pointer font-bold">Agent Ops</summary>
      {error && <p className="mt-2 text-[14px] text-ink-soft">{error}</p>}
      {!data && !error && <p className="mt-2 text-[14px] text-ink-soft">Loading…</p>}
      {data && (
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[14px]">
          <dt className="text-ink-soft">AI chain</dt><dd>{data.ai.chain.join(' → ')}</dd>
          <dt className="text-ink-soft">Embeddings</dt><dd>{data.ai.embeddings}</dd>
          <dt className="text-ink-soft">Runs</dt><dd>{data.runs.total} ({data.runs.failed} failed) · {data.runs.followUps} follow-ups</dd>
          <dt className="text-ink-soft">Latency p50 / p95</dt><dd>{data.latencyMs.p50 ?? '–'} / {data.latencyMs.p95 ?? '–'} ms</dd>
          <dt className="text-ink-soft">Planner mix</dt><dd>{mix(data.providerMix.planner)}</dd>
          <dt className="text-ink-soft">Reviewer mix</dt><dd>{mix(data.providerMix.scorer)}</dd>
          <dt className="text-ink-soft">No-AI share</dt><dd>{pc(data.deterministicShare)}</dd>
          <dt className="text-ink-soft">Fallbacks (this server)</dt><dd>{data.ai.stats.fallbacks}{data.ai.coolingDown.length ? ` · cooling: ${data.ai.coolingDown.join(', ')}` : ''}</dd>
          <dt className="text-ink-soft">Approval rate</dt><dd>{pc(data.actions.approvalRate)} · {mix(data.actions.byStatus)}</dd>
          {data.ai.stats.lastError && (<><dt className="text-ink-soft">Last AI error</dt><dd className="break-words">{data.ai.stats.lastError}</dd></>)}
        </dl>
      )}
    </details>
  );
}
