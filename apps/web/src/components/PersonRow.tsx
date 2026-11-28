import type { ReactNode } from 'react';
import { Avatar, foundByText } from './ui';

/** One suggested person: who, why (from the matcher's data), and how good the fit is. */
export function PersonRow({ name, why, score, foundBy, role, extra }: { name: string; why: string; score: number; foundBy?: string; role?: string; extra?: ReactNode }) {
  const pct = Math.round(Math.max(0, Math.min(1, score)) * 100);
  return (
    <div className="flex gap-3 py-3">
      <Avatar name={name} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="truncate font-bold">
            {name}
            {role && <span className="font-normal text-ink-soft"> for {role}</span>}
          </p>
          <span className="shrink-0 font-display text-sm font-bold text-marker" title="Match score">
            {pct}%
          </span>
        </div>
        <p className="mt-0.5 text-[15px] leading-snug text-ink-soft">{why}</p>
        {foundBy && foundBy !== 'strict' && <p className="mt-1 text-[13px] text-ink-soft/80">Found as: {foundByText[foundBy] ?? foundBy}</p>}
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
          <div className="h-full rounded-full bg-marker" style={{ width: `${pct}%` }} />
        </div>
        {extra}
      </div>
    </div>
  );
}
