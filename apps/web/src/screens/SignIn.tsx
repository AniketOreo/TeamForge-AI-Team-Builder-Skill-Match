import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { Button, Notice } from '../components/ui';

export function SignIn() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'coral' | 'mint'; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    const { data, error } =
      mode === 'in'
        ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
        : await supabase.auth.signUp({ email: email.trim(), password, options: { data: { full_name: name.trim() } } });
    setBusy(false);
    if (error) return setNotice({ tone: 'coral', text: error.message });
    if (mode === 'up' && !data.session) setNotice({ tone: 'mint', text: 'Check your email to confirm your account, then sign in.' });
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <p className="font-display text-[15px] font-bold text-marker">TeamForge</p>
      <h1 className="mt-2 text-[40px] leading-[1.05] font-extrabold">
        Find your hackathon team before the clock starts.
      </h1>
      <p className="mt-3 text-[17px] text-ink-soft">Match by skills and free days. An assistant drafts the invites; you approve each one.</p>

      <form onSubmit={submit} className="mt-8 flex flex-col gap-3">
        {mode === 'up' && (
          <label className="block">
            <span className="text-sm text-ink-soft">Full name</span>
            <input required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className="mt-1 w-full rounded-xl border-[1.5px] border-line bg-card px-4 py-3" />
          </label>
        )}
        <label className="block">
          <span className="text-sm text-ink-soft">Email</span>
          <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="mt-1 w-full rounded-xl border-[1.5px] border-line bg-card px-4 py-3" />
        </label>
        <label className="block">
          <span className="text-sm text-ink-soft">Password</span>
          <input required type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} className="mt-1 w-full rounded-xl border-[1.5px] border-line bg-card px-4 py-3" />
        </label>
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
        <Button type="submit" busy={busy} className="mt-2">
          {mode === 'in' ? 'Sign in' : 'Create account'}
        </Button>
      </form>

      <button onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setNotice(null); }} className="mt-4 self-start text-[15px] font-bold text-marker underline-offset-4 hover:underline">
        {mode === 'in' ? 'New here? Create an account' : 'Have an account? Sign in'}
      </button>

      {mode === 'in' && (
        <p className="mt-8 rounded-xl border-[1.5px] border-dashed border-line px-4 py-3 text-[15px] text-ink-soft">
          Demo: sign in as <span className="font-bold text-ink">aarav.sharma@demo.teamforge.app</span> with the SEED_PASSWORD from the API's .env.
        </p>
      )}
    </main>
  );
}
