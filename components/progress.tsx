'use client';

import { Check } from 'lucide-react';
import type { Stage } from '@/lib/chat/client';

const STEPS: { stage: Stage; label: string }[] = [
  { stage: 'checking', label: 'Checking your question' },
  { stage: 'reading', label: 'Reading your manual' },
  { stage: 'writing', label: 'Writing your answer' },
];
const ORDER: Stage[] = ['checking', 'reading', 'writing', 'done'];

/** The wait, shown as the sheet's checkbox rows: finished steps stay checked, one row marks "now". */
export function Progress({ stage }: { stage: Stage }) {
  const at = ORDER.indexOf(stage);
  return (
    <div className="rounded-2xl border border-line bg-sheet px-5 py-4" role="status" aria-live="polite">
      <ul className="space-y-3">
        {STEPS.map((s, i) => {
          const done = i < at;
          const now = i === at;
          return (
            <li key={s.stage} className={`flex items-center gap-3 ${done || now ? 'text-ink' : 'text-ink-2'}`}>
              <span
                aria-hidden
                className={`flex size-7 shrink-0 items-center justify-center rounded-md border-2 ${
                  done ? 'border-shell bg-shell text-shell-ink' : now ? 'border-shell' : 'border-line-strong'
                }`}
              >
                {done && <Check className="size-4" strokeWidth={3} />}
                {now && <span className="step-active-dot size-2.5 rounded-full bg-shell" />}
              </span>
              <span className={now ? 'font-bold' : ''}>
                {s.label}
                {now && <span className="sr-only"> (in progress)</span>}
                {done && <span className="sr-only"> (done)</span>}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-small text-ink-2">This can take a minute or so while we double-check safety.</p>
    </div>
  );
}
