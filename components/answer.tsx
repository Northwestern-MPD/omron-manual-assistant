'use client';

import { BookOpen, Check, Phone } from 'lucide-react';
import { toBlocks, type Turn } from '@/lib/chat/client';
import { CUSTOMER_CARE_PHONE, URGENT_LINE } from '@/lib/safety/levels';
import { ZONES, ZoneHeader } from './shell';

function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : p))}
    </>
  );
}

export function ReplyBody({ text }: { text: string }) {
  return (
    <div className="space-y-4">
      {toBlocks(text).map((b, i) => {
        if (b.kind === 'p') return <p key={i}><Rich text={b.text} /></p>;
        if (b.kind === 'ol')
          return (
            <ol key={i} className="space-y-2.5">
              {b.items.map((item, j) => (
                <li key={j} className="grid grid-cols-[2rem_1fr] gap-2">
                  <span aria-hidden className="mt-0.5 flex size-7 items-center justify-center rounded-full bg-shell text-[0.9375rem] font-bold text-shell-ink">
                    {j + 1}
                  </span>
                  <span><Rich text={item} /></span>
                </li>
              ))}
            </ol>
          );
        if (b.kind === 'ul')
          return (
            <ul key={i} className="space-y-2">
              {b.items.map((item, j) => (
                <li key={j} className="grid grid-cols-[1.25rem_1fr] gap-2">
                  <span aria-hidden className="mt-[0.7em] size-2 rounded-full bg-ink-2" />
                  <span><Rich text={item} /></span>
                </li>
              ))}
            </ul>
          );
        return (
          <p key={i} className="flex items-start gap-2 border-t border-line pt-4 text-small text-ink-2">
            <BookOpen aria-hidden className="mt-0.5 size-5 shrink-0" />
            <span>
              From your manual: <span className="font-bold text-ink">{b.text}</span>
            </span>
          </p>
        );
      })}
    </div>
  );
}

function CareContacts() {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <a
        href={`tel:${CUSTOMER_CARE_PHONE}`}
        className="flex min-h-12 items-center gap-3 rounded-xl border border-line-strong bg-sheet px-4 py-2 text-care-ink no-underline hover:border-care-ink"
      >
        <Phone aria-hidden className="size-5 shrink-0" />
        <span className="leading-snug">
          <span className="block text-small">Scale problems</span>
          <span className="font-bold">Omron care <span className="whitespace-nowrap">{CUSTOMER_CARE_PHONE}</span></span>
        </span>
      </a>
      <div className="flex min-h-12 items-center gap-3 rounded-xl border border-line-strong bg-sheet px-4 py-2 text-care-ink">
        <Phone aria-hidden className="size-5 shrink-0" />
        <span className="leading-snug">
          <span className="block text-small">Health questions</span>
          <span className="font-bold">Your doctor</span>
        </span>
      </div>
    </div>
  );
}

export function EmergencyCard({ text }: { text: string }) {
  return (
    <div role="alert" className="answer-enter overflow-hidden rounded-2xl border-2 border-zone-red bg-sheet">
      <ZoneHeader level="emergency" />
      <div className="space-y-5 px-5 py-6">
        <p className="text-alarm font-bold text-zone-red">{text}</p>
        <a
          href="tel:911"
          className="flex min-h-14 items-center justify-center gap-3 rounded-xl bg-zone-red px-5 text-[1.25rem] font-bold text-white no-underline hover:brightness-110"
        >
          <Phone aria-hidden className="size-6" />
          Call 911
        </a>
        <p className="text-small text-ink-2">If you're not in the US, call your local emergency number.</p>
      </div>
    </div>
  );
}

export function AnswerCard({ turn }: { turn: Turn }) {
  const level = turn.level ?? (turn.notice?.level === 'urgent' ? 'urgent' : 'in_manual');
  if (turn.notice?.level === 'emergency') return <EmergencyCard text={turn.notice.text} />;
  const z = ZONES[level];
  return (
    <article className={`answer-enter overflow-hidden rounded-2xl border-2 bg-sheet ${z.border}`} aria-label="Answer">
      <ZoneHeader level={level} />
      <div className="space-y-5 px-5 py-5">
        {turn.notice?.level === 'urgent' && (
          <p role="alert" className="rounded-xl bg-zone-yellow-tint px-4 py-3 text-[1.25rem] font-bold text-zone-yellow-ink">
            {turn.notice.text || URGENT_LINE}
          </p>
        )}
        <ReplyBody text={turn.reply} />
        {level === 'out_of_scope' && <CareContacts />}
        {turn.saved !== undefined && (
          <p className="flex items-center gap-2 text-small text-ink-2">
            {turn.saved ? (
              <>
                <Check aria-hidden className="size-4" /> Saved to your history, with personal details removed.
              </>
            ) : (
              <>Not saved to your history, to protect your privacy.</>
            )}
          </p>
        )}
      </div>
    </article>
  );
}
