import { useEffect, useRef, useState } from 'react';
import { api, errorText } from '../lib/api';
import { supabase } from '../lib/supabase';
import type { AgentAction, AgentResult, OptionKey, OptionSwitch } from '../lib/types';
import { AgentOps } from '../components/AgentOps';
import { ApprovalSlip } from '../components/ApprovalSlip';
import { PersonRow } from '../components/PersonRow';
import { Button, Notice } from '../components/ui';
import { VOICE_EVENT } from '../lib/native';
import { transcriptOf } from '../lib/speech';

const SUGGESTIONS = [
  'Build my team for a fintech hack: React, backend and a pitcher, free weekends',
  'I need an ML person and a designer for a health app',
  'Find a Flutter or React Native dev who is free on Saturdays',
];

export function Concierge() {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AgentResult | null>(null);
  const [actions, setActions] = useState<AgentAction[]>([]);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [switching, setSwitching] = useState<OptionKey | null>(null);
  const [refineText, setRefineText] = useState('');
  const [listening, setListening] = useState(false);
  const [reading, setReading] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);
  const [pdf, setPdf] = useState<{ name: string; data: string } | null>(null);
  const Speech = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
  const recRef = useRef<any>(null);

  // Cards waiting from earlier sessions stay visible after a refresh.
  useEffect(() => {
    supabase
      .from('agent_actions')
      .select('id, type, status, reason, payload, depends_on, result, error, created_at')
      .eq('status', 'pending')
      .order('created_at')
      .then(({ data }) => data && setActions((cur) => (cur.length ? cur : (data as AgentAction[]))));
  }, []);

  // Speech from the native mic button lands in the box, ready to edit or send.
  useEffect(() => {
    const onVoice = (e: Event) => {
      const { text } = (e as CustomEvent<{ text: string }>).detail;
      if (text) setMessage(text);
    };
    window.addEventListener(VOICE_EVENT, onVoice);
    return () => window.removeEventListener(VOICE_EVENT, onVoice);
  }, []);

  // Stop the mic if the screen closes while it is listening.
  useEffect(() => () => recRef.current?.abort(), []);

  // Browser mic (the Expo shell has its own native mic, handled above).
  // Each result event carries everything heard so far, so the box is rebuilt from what was typed
  // before plus that, never appended to: repeated events can't write the same words twice.
  function listen() {
    if (!Speech) return;
    if (recRef.current) return recRef.current.stop(); // second tap = done talking
    const before = message.trim();
    const rec = new Speech();
    recRef.current = rec; // set before start(), so a quick double tap can't open a second mic
    rec.lang = navigator.language || 'en-IN';
    rec.interimResults = true; // words show up while you speak
    rec.continuous = false;
    rec.onresult = (e: any) => {
      const heard = transcriptOf(e.results);
      if (heard) setMessage(before ? `${before} ${heard}` : heard);
    };
    rec.onerror = (e: any) => {
      if (e?.error !== 'aborted' && e?.error !== 'no-speech') setError('Could not hear that. Check mic permission and try again.');
    };
    rec.onend = () => {
      recRef.current = null;
      setListening(false);
    };
    setError(null);
    setListening(true);
    rec.start();
  }

  // Photo of a brief → shrink to 1024px JPEG in the browser → the API reads it into a goal
  async function readPhoto(file: File) {
    setReading(true);
    setError(null);
    try {
      const img = await createImageBitmap(file);
      const k = Math.min(1, 1024 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      const data = c.toDataURL('image/jpeg', 0.8);
      const r = await api<{ goal: string }>('/brief/extract', { data, mediaType: 'image/jpeg' });
      setMessage(r.goal);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setReading(false);
      if (photoRef.current) photoRef.current.value = '';
    }
  }

  // Hackathon problem statement PDF → held as an attachment; sent with the typed note on submit
  async function attachPdf(file: File) {
    if (pdfRef.current) pdfRef.current.value = '';
    if (file.size > 3_000_000) return setError('That PDF is over 3 MB. Try a smaller file.');
    setError(null);
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result));
        fr.onerror = () => reject(new Error('Could not open that file.'));
        fr.readAsDataURL(file);
      });
      setPdf({ name: file.name, data });
    } catch (e) {
      setError(errorText(e));
    }
  }

  // Submit: with a PDF, the API reads the problem statement + the note ("I already have a frontend dev") into one request
  async function submit() {
    if (!pdf) return ask();
    setReading(true);
    setError(null);
    let goal: string;
    try {
      goal = (await api<{ goal: string }>('/brief/extract', { data: pdf.data, mediaType: 'application/pdf', note: message.trim() || undefined })).goal;
    } catch (e) {
      setError(errorText(e));
      return;
    } finally {
      setReading(false);
    }
    setMessage(goal);
    if (await ask(goal)) setPdf(null);
  }

  async function ask(text = message, refineOf?: string): Promise<boolean> {
    if (text.trim().length < 3) return false;
    setBusy(true);
    setError(null);
    try {
      const r = refineOf
        ? await api<AgentResult>(`/agent/runs/${refineOf}/refine`, { instruction: text.trim() })
        : await api<AgentResult>('/agent', { message: text.trim() });
      if (refineOf) setRefineText('');
      setResult(r);
      setFresh(new Set(r.actions.map((a) => a.id)));
      setActions((cur) => [...r.actions, ...cur.filter((a) => !r.actions.some((n) => n.id === a.id))]);
      setMessage('');
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  // Swap the pending invites to another of the 3 options (still nothing is sent until approved)
  async function choose(key: OptionKey) {
    if (!result || key === result.selected) return;
    setSwitching(key);
    setError(null);
    try {
      const r = await api<OptionSwitch>(`/agent/runs/${result.runId}/options/${key}`);
      setResult({ ...result, selected: r.selected, team: r.team });
      setFresh(new Set(r.actions.map((a) => a.id)));
      setActions((cur) => [
        ...r.actions,
        ...cur.map((a) => (r.rejected.includes(a.id) ? { ...a, status: 'rejected' as const } : a)).filter((a) => !r.actions.some((n) => n.id === a.id)),
      ]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSwitching(null);
    }
  }

  const update = (a: AgentAction) => setActions((cur) => cur.map((x) => (x.id === a.id ? a : x)));
  const blockedBy = (a: AgentAction) => {
    const parent = a.depends_on && actions.find((x) => x.id === a.depends_on);
    return parent && parent.status !== 'executed' ? String(parent.payload.name ?? 'Create team') : undefined;
  };
  const waiting = actions.filter((a) => a.status === 'pending').length;
  const picks = result?.team.filter((t) => t.pick) ?? [];

  return (
    <div>
      <header className="mb-5">
        <h1 className="text-[28px] leading-tight font-extrabold">Who do you need?</h1>
        <p className="mt-1 text-ink-soft">Describe your project and the people you are missing. The assistant suggests teammates, and nothing is sent until you approve it.</p>
      </header>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="rounded-2xl border-[1.5px] border-line bg-card p-3 focus-within:border-marker"
      >
        <label htmlFor="ask" className="sr-only">Your request</label>
        <textarea
          id="ask"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit();
          }}
          rows={3}
          maxLength={1000}
          placeholder={pdf ? 'Optional note, e.g. I already have a frontend dev, find the rest.' : 'e.g. Fintech hack this weekend, I do design. Need React and backend. Or attach the problem statement PDF.'}
          className="w-full resize-none bg-transparent px-1 text-[17px] leading-snug outline-none placeholder:text-ink-soft/60"
        />
        {pdf && (
          <div className="mb-2 flex">
            <span className="flex items-center gap-2 rounded-lg border-[1.5px] border-marker px-2.5 py-1 text-[14px]">
              📄 <span className="max-w-[220px] truncate">{pdf.name}</span>
              <button type="button" onClick={() => setPdf(null)} aria-label="Remove the PDF" className="text-ink-soft hover:text-ink">✕</button>
            </span>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {Speech && (
            <button type="button" onClick={listen} aria-label={listening ? 'Stop listening' : 'Speak your request'} className={`rounded-lg border-[1.5px] px-2.5 py-1.5 text-[14px] ${listening ? 'border-marker text-ink' : 'border-line text-ink-soft hover:border-marker'}`}>
              {listening ? '■ Stop' : '🎤 Speak'}
            </button>
          )}
          <button type="button" onClick={() => photoRef.current?.click()} disabled={reading} aria-label="Read a photo of the brief" className="rounded-lg border-[1.5px] border-line px-2.5 py-1.5 text-[14px] text-ink-soft hover:border-marker">
            {reading ? 'Reading…' : '📷 Brief photo'}
          </button>
          <input ref={photoRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => e.target.files?.[0] && readPhoto(e.target.files[0])} />
          <button type="button" onClick={() => pdfRef.current?.click()} disabled={reading || busy} aria-label="Attach a hackathon problem statement PDF" className="rounded-lg border-[1.5px] border-line px-2.5 py-1.5 text-[14px] text-ink-soft hover:border-marker">
            📄 PDF
          </button>
          <input ref={pdfRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => e.target.files?.[0] && attachPdf(e.target.files[0])} />
          <Button type="submit" busy={busy || (reading && !!pdf)} disabled={!pdf && message.trim().length < 3}>
            {reading && pdf ? 'Reading PDF…' : busy ? 'Finding teammates…' : 'Find teammates'}
          </Button>
        </div>
      </form>

      {!result && !busy && (
        <div className="mt-3 flex flex-col gap-2">
          {SUGGESTIONS.map((s) => (
            <button key={s} onClick={() => ask(s)} className="rounded-xl border-[1.5px] border-dashed border-line px-3 py-2 text-left text-[15px] text-ink-soft hover:border-marker hover:text-ink">
              {s}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="mt-4">
          <Notice>{error}</Notice>
        </div>
      )}

      {result && (
        <section className="mt-7" aria-label="Suggested team">
          <h2 className="text-[22px] font-bold">{result.plan.teamName}</h2>
          <p className="mt-1 text-[15px] text-ink-soft">{result.plan.reasoning}</p>
          {result.plan.unknownSkills.length > 0 && (
            <p className="mt-2 text-[15px] text-ink-soft">No students list {result.plan.unknownSkills.join(', ')} yet, so those were skipped.</p>
          )}
          {result.options?.length > 0 && (
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Team options">
              {result.options.map((o) => {
                const on = o.key === result.selected;
                return (
                  <button
                    key={o.key}
                    role="radio"
                    aria-checked={on}
                    disabled={switching !== null}
                    onClick={() => choose(o.key)}
                    className={`rounded-xl border-[1.5px] px-3 py-2 text-left transition ${on ? 'border-marker bg-card' : 'border-line hover:border-marker'}`}
                  >
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="font-bold">{o.label}</span>
                      <span className="text-[13px] text-ink-soft">{Math.round(o.optionScore * 100)}</span>
                    </span>
                    <span className="mt-0.5 block text-[13px] text-ink-soft">
                      {switching === o.key ? 'Switching…' : o.sameAs ? `Same people as ${result.options.find((x) => x.key === o.sameAs)?.label}` : o.summary}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="mt-3 divide-y divide-line rounded-2xl bg-card px-4">
            {picks.length === 0 && <p className="py-4 text-ink-soft">Nobody fits yet. Try fewer required skills or other days.</p>}
            {picks.map((t) => (
              <PersonRow
                key={t.role}
                name={t.pick!.name}
                role={t.role}
                why={t.pick!.why}
                score={t.pick!.score}
                foundBy={t.pick!.foundBy}
                extra={
                  <>
                    {t.pick!.note && <p className="mt-1 text-[14px]">{t.pick!.note}</p>}
                    {(t.pick!.evidence?.length ?? 0) > 0 && (
                      <ul className="mt-2 flex flex-wrap gap-1" aria-label="Evidence">
                        {t.pick!.evidence!.slice(0, 5).map((e) => (
                          <li key={e.id} className="rounded-md border border-line px-1.5 py-0.5 text-[12px] text-ink-soft">
                            <span className="font-semibold">{e.id}</span> {e.text}
                          </li>
                        ))}
                      </ul>
                    )}
                    {t.alternates.length > 0 && <p className="mt-2 text-[13px] text-ink-soft">Also good: {t.alternates.map((a) => a.name).join(', ')}</p>}
                  </>
                }
              />
            ))}
          </div>
          {!result.llmReview && <p className="mt-2 text-[13px] text-ink-soft">Ranked by skills and availability only; the AI review was unavailable.</p>}
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              ask(refineText, result.runId);
            }}
          >
            <label htmlFor="refine" className="sr-only">Change something</label>
            <input
              id="refine"
              value={refineText}
              onChange={(e) => setRefineText(e.target.value)}
              maxLength={500}
              placeholder="Change something, e.g. swap Asha for someone free on weekends"
              className="min-w-0 flex-1 rounded-xl border-[1.5px] border-line bg-card px-3 py-2 text-[15px] outline-none focus:border-marker"
            />
            <Button type="submit" busy={busy} disabled={refineText.trim().length < 3}>Refine</Button>
          </form>
          {result.ai && (
            <p className="mt-1 text-[12px] text-ink-soft">
              Plan: {result.ai.planner} · review: {result.ai.scorer} · drafts: {result.ai.drafts} · {Math.round(result.latencyMs / 100) / 10}s
            </p>
          )}
        </section>
      )}

      {actions.length > 0 && (
        <section className="mt-8" aria-label="Actions waiting for approval">
          <h2 className="text-[22px] font-bold">{waiting > 0 ? `${waiting} waiting for your approval` : 'All decided'}</h2>
          <p className="mt-1 mb-3 text-[15px] text-ink-soft">
            {waiting > 0 ? 'Edit anything before you approve. Approve the team first, then the invites.' : 'Invites you approved were sent. Replies show up in Inbox.'}
          </p>
          <div className="flex flex-col gap-4">
            {actions.map((a) => (
              <ApprovalSlip key={a.id} action={a} isNew={fresh.has(a.id)} blockedBy={blockedBy(a)} onChange={update} />
            ))}
          </div>
        </section>
      )}
      <AgentOps />
    </div>
  );
}
