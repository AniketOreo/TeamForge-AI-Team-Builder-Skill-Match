import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { describeAuthError } from '../lib/authErrors';
import { Button, Notice } from '../components/ui';

/** Supabase refuses a new code for the same email within 60 seconds */
const RESEND_AFTER = 60;
const inputClass = 'mt-1 w-full rounded-xl border-[1.5px] border-line bg-card px-4 py-3';

/**
 * Email-code sign-in, same as the mobile app: enter your email, get a 6-digit code, type it in.
 * New emails get an account on the first code. Password sign-in stays for the seeded demo accounts,
 * whose addresses can't receive email.
 */
export function SignIn() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [step, setStep] = useState<'email' | 'code' | 'password'>('email');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [notice, setNotice] = useState<{ tone: 'coral' | 'mint'; text: string } | null>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    setNotice(null);
    // Seeded demo addresses can't receive email; sending would only bounce
    if (/@demo\.teamforge\.app$/i.test(email.trim())) {
      return setNotice({ tone: 'coral', text: 'Demo accounts can\'t receive email. Use "Sign in with a password instead".' });
    }
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        shouldCreateUser: true,
        // The link in the email signs in this tab too (supabase-js reads it from the URL on load)
        emailRedirectTo: window.location.origin,
        // Only used when this creates the account; the database falls back to the email's first part
        data: mode === 'up' && name.trim() ? { full_name: name.trim() } : undefined,
      },
    });
    setBusy(false);
    if (error) return setNotice({ tone: 'coral', text: describeAuthError(error, 'send') });
    setCode('');
    setStep('code');
    setResendIn(RESEND_AFTER);
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    if (code.length < 6) return setNotice({ tone: 'coral', text: 'Enter the 6-digit code from your email.' });
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code, type: 'email' });
    setBusy(false);
    // On success the session listener in useSession swaps this screen for the app
    if (error) setNotice({ tone: 'coral', text: describeAuthError(error, 'verify') });
  }

  async function passwordSignIn(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setNotice({ tone: 'coral', text: describeAuthError(error, 'password') });
  }

  function backToEmail() {
    setStep('email');
    setCode('');
    setPassword('');
    setNotice(null);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <p className="font-display text-[15px] font-bold text-marker">TeamForge</p>
      <h1 className="mt-2 text-[40px] leading-[1.05] font-extrabold">
        Find your hackathon team before the clock starts.
      </h1>
      <p className="mt-3 text-[17px] text-ink-soft">Match by skills and free days. An assistant drafts the invites; you approve each one.</p>

      {step === 'email' && (
        <form onSubmit={sendCode} className="mt-8 flex flex-col gap-3">
          {mode === 'up' && (
            <label className="block">
              <span className="text-sm text-ink-soft">Full name</span>
              <input required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={inputClass} />
            </label>
          )}
          <label className="block">
            <span className="text-sm text-ink-soft">Email</span>
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={inputClass} />
          </label>
          {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
          <Button type="submit" busy={busy} className="mt-2">
            {mode === 'in' ? 'Email me a sign-in code' : 'Create account'}
          </Button>
          <p className="text-sm text-ink-soft">We'll email you a 6-digit code. No password needed.</p>
        </form>
      )}

      {step === 'code' && (
        <form onSubmit={verifyCode} className="mt-8 flex flex-col gap-3">
          <p className="text-[15px] text-ink-soft">
            We sent a 6-digit code to <span className="font-bold text-ink">{email.trim()}</span>. Enter it below, or click the link in the email.
          </p>
          <label className="block">
            <span className="text-sm text-ink-soft">Code</span>
            <input
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123456"
              className={`${inputClass} text-center text-[24px] tracking-[0.4em]`}
            />
          </label>
          {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
          <Button type="submit" busy={busy} className="mt-2">Verify and sign in</Button>
          <div className="flex flex-wrap gap-2">
            <Button type="button" tone="ghost" disabled={busy || resendIn > 0} onClick={() => sendCode()}>
              {resendIn > 0 ? `Resend code in ${resendIn}s` : 'Resend code'}
            </Button>
            <Button type="button" tone="ghost" onClick={backToEmail}>Use a different email</Button>
          </div>
        </form>
      )}

      {step === 'password' && (
        <form onSubmit={passwordSignIn} className="mt-8 flex flex-col gap-3">
          <label className="block">
            <span className="text-sm text-ink-soft">Email</span>
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={inputClass} />
          </label>
          <label className="block">
            <span className="text-sm text-ink-soft">Password</span>
            <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className={inputClass} />
          </label>
          {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
          <Button type="submit" busy={busy} className="mt-2">Sign in</Button>
          <Button type="button" tone="ghost" onClick={backToEmail} className="self-start">Use an email code instead</Button>
        </form>
      )}

      {step === 'email' && (
        <div className="mt-4 flex flex-col items-start gap-2">
          <button onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setNotice(null); }} className="text-[15px] font-bold text-marker underline-offset-4 hover:underline">
            {mode === 'in' ? 'New here? Create an account' : 'Have an account? Sign in'}
          </button>
          {mode === 'in' && (
            <button onClick={() => { setStep('password'); setNotice(null); }} className="text-sm text-ink-soft underline-offset-4 hover:underline">
              Sign in with a password instead
            </button>
          )}
        </div>
      )}

      {step === 'password' && (
        <p className="mt-8 rounded-xl border-[1.5px] border-dashed border-line px-4 py-3 text-[15px] text-ink-soft">
          Demo: sign in as <span className="font-bold text-ink">aarav.sharma@demo.teamforge.app</span> with the SEED_PASSWORD from the API's .env.
        </p>
      )}
    </main>
  );
}
