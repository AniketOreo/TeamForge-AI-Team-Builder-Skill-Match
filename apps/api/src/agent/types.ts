import type { ProviderName } from '../lib/ai.js';
import type { Candidate } from '../lib/matching.js';

export type AiSource = Exclude<ProviderName, 'none'> | 'deterministic';

/** A fact from the database that a why-line or AI note may cite as [E#]. */
export type Evidence = { id: string; kind: 'skill' | 'availability' | 'history' | 'similarity'; text: string };

export type Slot = {
  role: string;
  mustHaveIds: number[];
  niceToHaveIds: number[];
  skillNames: string[];
  minLevel: number;
};

export type TeamPlan = {
  teamName: string;
  domain: string | null;
  days: number[] | null;
  slots: Slot[];
  reasoning: string;
  unknownSkills: string[]; // names the LLM produced that are not in the skills table
  source: AiSource; // which provider wrote the plan, or 'deterministic'
};

export type ScoredCandidate = Candidate & {
  ruleScore: number;
  llmScore: number | null;
  score: number;
  why: string;
  note: string | null; // one sentence from the LLM, shown after the why-line
  disagreement: boolean; // rule and LLM scores differ by more than 0.25
  evidence: Evidence[];
};

export type SlotResult = { slot: Slot; candidates: ScoredCandidate[] };

export type TeamPick = { slot: Slot; pick: ScoredCandidate | null; alternates: ScoredCandidate[] };

export type TraceStep = { step: string; ms: number; detail: string };

export type OptionKey = 'best' | 'available' | 'skills';

export type TeamOption = {
  key: OptionKey;
  label: string;
  picks: TeamPick[];
  metrics: { coverage: number; strength: number; overlap: number; semantic: number; redundancy: number };
  optionScore: number;
  summary: string;
};

/** What gets proposed as invites: one row per filled role. */
export type Member = { role: string; userId: string; name: string; why: string };
