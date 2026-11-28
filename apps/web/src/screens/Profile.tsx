import { useEffect, useState } from 'react';
import { api, errorText } from '../lib/api';
import { supabase } from '../lib/supabase';
import { DAYS } from '../lib/types';
import { Button, Notice, Pips, ScreenTitle } from '../components/ui';

type Skill = { id: number; name: string };

export function Profile({ userId }: { userId: string }) {
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [college, setCollege] = useState('');
  const [catalog, setCatalog] = useState<Skill[]>([]);
  const [levels, setLevels] = useState<Record<number, number>>({});
  const [days, setDays] = useState<Set<number>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'mint' | 'coral'; text: string } | null>(null);

  useEffect(() => {
    Promise.all([
      supabase.from('users').select('full_name, bio, college').eq('id', userId).single(),
      supabase.from('skills').select('id, name').order('name'),
      supabase.from('user_skills').select('skill_id, level').eq('user_id', userId),
      supabase.from('availability').select('day_of_week').eq('user_id', userId),
    ]).then(([u, s, us, av]) => {
      if (u.data) {
        setName(u.data.full_name ?? '');
        setBio(u.data.bio ?? '');
        setCollege(u.data.college ?? '');
      }
      setCatalog((s.data ?? []) as Skill[]);
      setLevels(Object.fromEntries((us.data ?? []).map((r) => [r.skill_id, r.level])));
      setDays(new Set((av.data ?? []).map((r) => r.day_of_week as number)));
      setLoaded(true);
    });
  }, [userId]);

  async function save() {
    setBusy(true);
    setNotice(null);
    try {
      const must = (r: { error: { message: string } | null }) => {
        if (r.error) throw new Error(r.error.message);
      };
      must(await supabase.from('users').update({ full_name: name.trim(), bio: bio.trim() || null, college: college.trim() || null }).eq('id', userId));
      must(await supabase.from('user_skills').delete().eq('user_id', userId));
      const skillRows = Object.entries(levels).filter(([, l]) => l > 0).map(([id, l]) => ({ user_id: userId, skill_id: Number(id), level: l }));
      if (skillRows.length) must(await supabase.from('user_skills').insert(skillRows));
      must(await supabase.from('availability').delete().eq('user_id', userId));
      const dayRows = [...days].map((d) => ({ user_id: userId, day_of_week: d, start_time: '10:00', end_time: '17:00' }));
      if (dayRows.length) must(await supabase.from('availability').insert(dayRows));
      // Refresh this profile's embedding so matching uses the new details (guide step 3).
      await api('/profile/embed');
      setNotice({ tone: 'mint', text: 'Profile saved. Matches now use your new details.' });
    } catch (e) {
      setNotice({ tone: 'coral', text: `Couldn't save: ${errorText(e)}` });
    } finally {
      setBusy(false);
    }
  }

  if (!loaded) return <p className="text-ink-soft">Loading your profile…</p>;

  return (
    <div>
      <ScreenTitle title="Your profile" sub="This is what the matcher and the assistant see when they suggest you to others." />

      <div className="flex flex-col gap-4 rounded-2xl bg-card p-4">
        <label className="block">
          <span className="text-sm text-ink-soft">Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded-lg border-[1.5px] border-line bg-paper px-3 py-2" />
        </label>
        <label className="block">
          <span className="text-sm text-ink-soft">College</span>
          <input value={college} onChange={(e) => setCollege(e.target.value)} className="mt-1 w-full rounded-lg border-[1.5px] border-line bg-paper px-3 py-2" />
        </label>
        <label className="block">
          <span className="text-sm text-ink-soft">About you</span>
          <textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={3} placeholder="What you like to build, what you want to learn" className="mt-1 w-full resize-y rounded-lg border-[1.5px] border-line bg-paper px-3 py-2" />
        </label>
      </div>

      <h2 className="mt-7 mb-1 text-[22px] font-bold">Skills</h2>
      <p className="mb-3 text-[15px] text-ink-soft">Tap a dot to set your level from 1 (learning) to 5 (could teach it). Tap it again to clear.</p>
      <ul className="divide-y divide-line rounded-2xl bg-card px-4">
        {catalog.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-3 py-1.5">
            <span className={levels[s.id] ? 'font-bold' : 'text-ink-soft'}>{s.name}</span>
            <Pips level={levels[s.id] ?? 0} label={`${s.name} level`} onChange={(l) => setLevels((cur) => ({ ...cur, [s.id]: l }))} />
          </li>
        ))}
      </ul>

      <h2 className="mt-7 mb-1 text-[22px] font-bold">Free days</h2>
      <p className="mb-3 text-[15px] text-ink-soft">Days you can usually work on a project.</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Free days">
        {DAYS.map((d, i) => {
          const on = days.has(i);
          return (
            <button
              key={d}
              type="button"
              aria-pressed={on}
              onClick={() => setDays((cur) => {
                const next = new Set(cur);
                if (on) next.delete(i);
                else next.add(i);
                return next;
              })}
              className={`min-h-11 min-w-14 rounded-full border-[1.5px] px-3 font-bold ${on ? 'border-marker bg-marker text-white' : 'border-line bg-card text-ink-soft'}`}
            >
              {d}
            </button>
          );
        })}
      </div>

      <div className="sticky bottom-24 mt-8">
        {notice && (
          <div className="mb-3">
            <Notice tone={notice.tone}>{notice.text}</Notice>
          </div>
        )}
        <Button onClick={save} busy={busy} disabled={!name.trim()} className="w-full shadow-lg shadow-marker/30">
          Save profile
        </Button>
      </div>
    </div>
  );
}
