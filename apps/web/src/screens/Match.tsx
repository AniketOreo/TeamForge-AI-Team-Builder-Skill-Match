import { useEffect, useState } from 'react';
import { api, errorText } from '../lib/api';
import { supabase } from '../lib/supabase';
import type { MatchResult } from '../lib/types';
import { PersonRow } from '../components/PersonRow';
import { Notice, ScreenTitle } from '../components/ui';

type Project = { id: string; title: string; domain: string | null; description: string | null; owner_id: string; required_skills: number[] };

export function Match({ userId }: { userId: string }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [skills, setSkills] = useState<Map<number, string>>(new Map());
  const [open, setOpen] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, MatchResult[]>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('projects')
      .select('id, title, domain, description, owner_id, required_skills')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => (error ? setError(error.message) : setProjects((data ?? []) as Project[])));
    supabase
      .from('skills')
      .select('id, name')
      .then(({ data }) => setSkills(new Map((data ?? []).map((s) => [s.id as number, s.name as string]))));
  }, []);

  async function toggle(p: Project) {
    if (open === p.id) return setOpen(null);
    setOpen(p.id);
    if (results[p.id]) return;
    setBusy(p.id);
    setError(null);
    try {
      const r = await api<MatchResult[]>('/match', { projectId: p.id });
      setResults((cur) => ({ ...cur, [p.id]: r }));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <ScreenTitle title="Projects" sub="Open a project to see the students who fit it best, ranked by skills, free days and past work." />
      {error && <Notice>{error}</Notice>}
      {projects.length === 0 && !error && <Notice tone="ink">No projects yet.</Notice>}
      <ul className="flex flex-col gap-3">
        {projects.map((p) => {
          const isOpen = open === p.id;
          const list = results[p.id];
          return (
            <li key={p.id} className="rounded-2xl border-[1.5px] border-line bg-card">
              <button onClick={() => toggle(p)} aria-expanded={isOpen} className="flex w-full items-start gap-3 p-4 text-left">
                <div className="min-w-0 flex-1">
                  <h2 className="text-[19px] font-bold">
                    {p.title}
                    {p.owner_id === userId && <span className="ml-2 align-middle text-sm font-normal text-ink-soft">(yours)</span>}
                  </h2>
                  {p.description && <p className="mt-0.5 text-[15px] text-ink-soft">{p.description}</p>}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {p.domain && <span className="rounded-full bg-hl px-2.5 py-0.5 text-[13px] font-bold">{p.domain}</span>}
                    {p.required_skills.map((id) => (
                      <span key={id} className="rounded-full border-[1.5px] border-line px-2.5 py-0.5 text-[13px]">
                        {skills.get(id) ?? '…'}
                      </span>
                    ))}
                  </div>
                </div>
                <span className={`mt-1 text-xl text-ink-soft transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden>
                  ⌄
                </span>
              </button>
              {isOpen && (
                <div className="border-t-[1.5px] border-line px-4">
                  {busy === p.id && <p className="py-4 text-ink-soft">Ranking students…</p>}
                  {list && list.length === 0 && <p className="py-4 text-ink-soft">Nobody fits this project yet.</p>}
                  <div className="divide-y divide-line">
                    {list?.map((m) => (
                      <PersonRow key={m.userId} name={m.name} why={m.why} score={m.score} foundBy={m.foundBy} />
                    ))}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
