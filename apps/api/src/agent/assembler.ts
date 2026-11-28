import type { SlotResult, TeamPick } from './types.js';

/** Fill the hardest slot first (fewest candidates), never pick one person twice. */
export function assemble(results: SlotResult[]): TeamPick[] {
  const taken = new Set<string>();
  const order = results.map((r, i) => i).sort((a, b) => results[a]!.candidates.length - results[b]!.candidates.length);
  const picks = new Map<number, TeamPick>();

  for (const i of order) {
    const r = results[i]!;
    const free = r.candidates.filter((c) => !taken.has(c.user_id));
    const pick = free.at(0) ?? null;
    if (pick) taken.add(pick.user_id);
    picks.set(i, { slot: r.slot, pick, alternates: free.slice(1, 3) });
  }
  return results.map((_, i) => picks.get(i)!);
}
