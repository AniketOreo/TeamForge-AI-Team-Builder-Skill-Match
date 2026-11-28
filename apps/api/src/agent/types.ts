import type { Candidate } from '../lib/matching.js';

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
};

export type ScoredCandidate = Candidate & {
  ruleScore: number;
  llmScore: number | null;
  score: number;
  why: string;
  note: string | null; // one sentence from the LLM, shown after the why-line
  disagreement: boolean; // rule and LLM scores differ by more than 0.25
};

export type SlotResult = { slot: Slot; candidates: ScoredCandidate[] };

export type TeamPick = { slot: Slot; pick: ScoredCandidate | null; alternates: ScoredCandidate[] };

export type TraceStep = { step: string; ms: number; detail: string };
