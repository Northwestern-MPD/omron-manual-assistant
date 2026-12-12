'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, MessageCirclePlus } from 'lucide-react';
import { AnswerCard } from '@/components/answer';
import { BarLink, SafetyStrip, TopBar } from '@/components/shell';
import type { Turn } from '@/lib/chat/client';
import { EMERGENCY_MESSAGE, type TriageLevel } from '@/lib/safety/levels';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  level: TriageLevel | null;
}

/** Pairs saved messages back into question-and-answer turns. */
function toTurns(messages: Message[]): Turn[] {
  const turns: Turn[] = [];
  for (const m of messages) {
    if (m.role === 'user') turns.push({ question: m.content, stage: 'done', reply: '', level: m.level ?? undefined });
    else if (turns.length) {
      const t = turns[turns.length - 1];
      t.reply = m.content;
      t.level = m.level ?? t.level;
      if (t.level === 'emergency') t.notice = { level: 'emergency', text: EMERGENCY_MESSAGE };
    }
  }
  return turns;
}

function Conversation() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [turns, setTurns] = useState<Turn[] | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    fetch(`/api/conversations/${id}`)
      .then((r) => {
        if (r.status === 401) return router.replace('/sign-in');
        if (!r.ok) return setMissing(true);
        return r.json().then((body) => setTurns(toTurns(body.messages)));
      })
      .catch(() => setMissing(true));
  }, [id, router]);

  return (
    <>
      <TopBar action={<BarLink href="/history" icon={<ArrowLeft aria-hidden className="size-5" />}>History</BarLink>} />
      <main id="main" tabIndex={-1} className="focus:outline-none mx-auto w-full max-w-2xl flex-1 space-y-8 px-5 pb-8 pt-8">
        <p className="text-small text-ink-2">A past conversation, saved with personal and health details removed.</p>
        {missing && <p role="alert">We couldn't find this conversation. It may have been deleted.</p>}
        {turns === null && !missing && <p className="text-ink-2" role="status">Loading…</p>}
        {turns?.map((turn, i) => (
          <div key={i} className="space-y-4">
            <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-shell px-4 py-3 text-shell-ink">
              <span className="sr-only">You asked: </span>
              {turn.question}
            </p>
            <AnswerCard turn={turn} />
          </div>
        ))}
        {!!turns?.length && (
          <Link
            href={`/?c=${id}`}
            className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-shell px-5 font-bold text-shell-ink no-underline hover:bg-shell-2"
          >
            <MessageCirclePlus aria-hidden className="size-5" /> Ask a follow-up
          </Link>
        )}
      </main>
      <footer className="mx-auto w-full max-w-2xl px-5 pb-6">
        <SafetyStrip />
      </footer>
    </>
  );
}

export default function ConversationPage() {
  return (
    <Suspense>
      <Conversation />
    </Suspense>
  );
}
