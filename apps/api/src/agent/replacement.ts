/** Slim shapes stored in agent_runs.result by runConcierge (see run.ts slimOption). */
export type SlimPerson = { userId: string; name: string; why?: string };
export type SlimSlot = { role: string; pick: SlimPerson | null; alternates: SlimPerson[] };
export type StoredRun = { selected?: string; options?: { key: string; team: SlimSlot[] }[]; team?: SlimSlot[] };

export const MAX_FOLLOWUPS_PER_ROLE = 2;

/**
 * Pure: the next person for a role, from the run that made the original invite.
 * Looks in the selected option first, then the other options; skips anyone in `exclude`.
 */
export function pickReplacement(run: StoredRun, role: string | null, exclude: Set<string>): SlimPerson | null {
  const want = (role ?? '').trim().toLowerCase();
  const options = [...(run.options ?? [])].sort((a, b) => Number(b.key === run.selected) - Number(a.key === run.selected));
  const teams = options.length ? options.map((o) => o.team) : run.team ? [run.team] : [];
  for (const team of teams) {
    for (const slot of team) {
      if (want && slot.role.trim().toLowerCase() !== want) continue;
      for (const p of [slot.pick, ...slot.alternates]) if (p && !exclude.has(p.userId)) return p;
    }
  }
  return null;
}
