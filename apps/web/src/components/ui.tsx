import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Tone = 'marker' | 'mint' | 'coral' | 'ghost';
const tones: Record<Tone, string> = {
  marker: 'bg-marker text-white hover:bg-marker-hover',
  mint: 'bg-mint text-white hover:bg-mint-hover',
  coral: 'bg-card text-coral border-[1.5px] border-coral/40 hover:bg-coral/5',
  ghost: 'bg-transparent text-ink-soft hover:text-ink hover:bg-ink/5',
};

export function Button({ tone = 'marker', busy, children, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; busy?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || busy}
      className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap justify-center gap-2 rounded-full px-5 font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${tones[tone]} ${className}`}
    >
      {busy && <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
      {children}
    </button>
  );
}

/** Initials in a circle; the colour is derived from the name so a person keeps theirs everywhere. */
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-display font-bold text-slate-900"
      style={{ width: size, height: size, fontSize: size * 0.38, background: `hsl(${hue} 85% 86%)` }}
      aria-hidden
    >
      {initials}
    </span>
  );
}

/** Skill level as five pips, filled up to `level`. */
export function Pips({ level, onChange, label }: { level: number; onChange?: (l: number) => void; label?: string }) {
  return (
    <span className="inline-flex gap-1" role={onChange ? 'radiogroup' : undefined} aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = n <= level;
        const dot = <span className={`block size-3 rounded-full border-[1.5px] ${on ? 'border-marker bg-marker' : 'border-line bg-card'}`} />;
        return onChange ? (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={n === level}
            aria-label={`Level ${n}`}
            onClick={() => onChange(n === level ? 0 : n)}
            className="flex size-7 items-center justify-center rounded-full"
          >
            {dot}
          </button>
        ) : (
          <span key={n}>{dot}</span>
        );
      })}
    </span>
  );
}

export function Notice({ tone = 'coral', children }: { tone?: 'coral' | 'mint' | 'ink'; children: ReactNode }) {
  const c = tone === 'coral' ? 'border-coral/40 text-coral bg-coral/5' : tone === 'mint' ? 'border-mint/40 text-mint-text bg-mint/5' : 'border-line text-ink-soft bg-card';
  return <p className={`rounded-xl border-[1.5px] px-4 py-3 text-[15px] ${c}`}>{children}</p>;
}

export function ScreenTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <header className="mb-5">
      <h1 className="text-[28px] leading-tight font-extrabold">{title}</h1>
      {sub && <p className="mt-1 text-ink-soft">{sub}</p>}
    </header>
  );
}

/** "how it was found" from the matcher's multi-pass search, in plain words */
export const foundByText: Record<string, string> = {
  strict: 'has every skill and matches your days',
  partial: 'has most of the skills, matches your days',
  'any-time': 'has most of the skills, different days',
  closest: 'closest profile overall',
};
