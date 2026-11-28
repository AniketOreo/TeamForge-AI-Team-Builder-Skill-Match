import { assemble } from './assembler.js';
import type { OptionKey, ScoredCandidate, SlotResult, TeamOption, TeamPick } from './types.js';

// Pure: three different teams from the same scored candidates, scored as a whole team.

const strength = (c: ScoredCandidate) => c.skill_coverage * c.avg_level;

const RANKERS: { key: OptionKey; label: string; cmp: (a: ScoredCandidate, b: ScoredCandidate) => number }[] = [
  { key: 'best', label: 'Best overall', cmp: (a, b) => b.score - a.score },
  { key: 'available', label: 'Most available', cmp: (a, b) => b.overlap_hours - a.overlap_hours || b.score - a.score },
  { key: 'skills', label: 'Strongest skills', cmp: (a, b) => strength(b) - strength(a) || b.score - a.score },
];

const round2 = (n: number) => Math.round(n * 100) / 100;
const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

export function teamMetrics(picks: TeamPick[]) {
  const people = picks.map((p) => p.pick).filter((c): c is ScoredCandidate => c !== null);
  const skills = people.flatMap((c) => c.matched_skills.map((s) => s.skill));
  return {
    coverage: round2(picks.length ? people.reduce((s, c) => s + c.skill_coverage, 0) / picks.length : 0),
    strength: round2(avg(people.map((c) => c.avg_level / 5))),
    overlap: round2(avg(people.map((c) => Math.min(c.overlap_hours / 6, 1)))),
    semantic: round2(avg(people.map((c) => Math.max(c.similarity, 0)))),
    redundancy: round2(skills.length ? 1 - new Set(skills).size / skills.length : 0),
  };
}

/** option score = 0.35·coverage + 0.2·strength + 0.25·overlap + 0.15·semantic − 0.05·redundancy */
export function optionScore(m: ReturnType<typeof teamMetrics>) {
  return round2(0.35 * m.coverage + 0.2 * m.strength + 0.25 * m.overlap + 0.15 * m.semantic - 0.05 * m.redundancy);
}

export function buildOptions(results: SlotResult[]): TeamOption[] {
  return RANKERS.map(({ key, label, cmp }) => {
    const picks = assemble(results.map((r) => ({ slot: r.slot, candidates: [...r.candidates].sort(cmp) })));
    const metrics = teamMetrics(picks);
    const filled = picks.filter((p) => p.pick).length;
    return {
      key,
      label,
      picks,
      metrics,
      optionScore: optionScore(metrics),
      summary: `${filled}/${picks.length} roles filled · ${Math.round(metrics.coverage * 100)}% skill coverage · ${Math.round(metrics.overlap * 100)}% schedule fit`,
    };
  });
}

/** The select step: highest team score wins; ties keep the "Best overall" order. */
export function recommend(options: TeamOption[]): TeamOption {
  return options.reduce((best, o) => (o.optionScore > best.optionScore ? o : best), options[0]!);
}

/** Same people in the same roles as an earlier option? The UI shows it as a duplicate. */
export function sameTeam(a: TeamPick[], b: TeamPick[]) {
  return a.length === b.length && a.every((p, i) => p.pick?.user_id === b[i]?.pick?.user_id);
}
