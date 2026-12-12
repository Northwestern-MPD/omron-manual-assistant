'use client';

import { useEffect, useReducer, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUp, ChevronRight, History, Plus } from 'lucide-react';
import { chatReducer, initialChat, parseSse } from '@/lib/chat/client';
import { CUSTOMER_CARE_PHONE } from '@/lib/safety/levels';
import { AnswerCard, ErrorCard } from './answer';
import { Progress } from './progress';
import { BarLink, SafetyStrip, TopBar } from './shell';

const EXAMPLES = ['How do I pair the scale with my phone?', 'What does "Err" on the display mean?', 'How do I set up a new user?'];
const MAX = 2000;
const WRITING_AFTER_MS = 9000;
const UNAVAILABLE_TEXT = `Sorry, I can't answer right now. Please try again in a moment. For help with your scale, you can call Omron customer care at ${CUSTOMER_CARE_PHONE}.`;

export function Chat({ continueId }: { continueId?: string }) {
  const router = useRouter();
  const [state, dispatch] = useReducer(chatReducer, { ...initialChat, conversationId: continueId });
  const [draft, setDraft] = useState('');
  const [ready, setReady] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const current = state.turns.at(-1);

  // First visit: the privacy notice comes before the first question.
  useEffect(() => {
    fetch('/api/privacy-ack')
      .then((r) => (r.status === 401 ? (router.replace('/sign-in'), null) : r.json()))
      .then((body) => {
        if (body && !body.accepted) router.replace('/privacy');
        else if (body) setReady(true);
      })
      .catch(() => setReady(true));
  }, [router]);

  // Reading the manual is quick; after a few seconds the agent is writing.
  useEffect(() => {
    if (current?.stage !== 'reading') return;
    const t = setTimeout(() => dispatch({ type: 'writing' }), WRITING_AFTER_MS);
    return () => clearTimeout(t);
  }, [current?.stage]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [state.turns.length, current?.stage]);

  async function ask(question: string, retrying = false) {
    const q = question.trim();
    if (!q || (state.busy && !retrying)) return;
    dispatch({ type: 'ask', question: q });
    setDraft('');
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: q, conversationId: state.conversationId }),
      });
      if (res.status === 401) return router.replace('/sign-in');
      if (res.status === 403) return router.replace('/privacy');
      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({}));
        return dispatch({ type: 'failed', message: body.error ?? 'Something went wrong. Please try again.' });
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      let finished = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const parsed = parseSse(buffer + value);
        buffer = parsed.rest;
        for (const event of parsed.events) {
          if (event.type === 'done' || event.type === 'error') finished = true;
          dispatch({ type: 'event', event });
        }
      }
      // The connection ended without an answer or an error: never leave the patient waiting.
      if (!finished) dispatch({ type: 'failed', message: UNAVAILABLE_TEXT });
    } catch {
      dispatch({ type: 'failed', message: `Your connection dropped. Please check it and try again. For help with your scale, you can call Omron customer care at ${CUSTOMER_CARE_PHONE}.` });
    }
  }

  function retry(question: string) {
    dispatch({ type: 'drop-last' });
    void ask(question, true);
  }

  function startOver() {
    dispatch({ type: 'reset' });
    router.replace('/');
    boxRef.current?.focus();
  }

  const empty = state.turns.length === 0;
  const over = draft.length > MAX;

  return (
    <>
      <TopBar
        action={
          <nav className="flex items-center gap-1" aria-label="Main">
            {!empty && !state.busy && (
              <button
                type="button"
                onClick={startOver}
                className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[1rem] font-bold text-shell-ink hover:bg-shell-2"
              >
                <Plus aria-hidden className="size-5" /> New<span className="sr-only sm:not-sr-only"> question</span>
              </button>
            )}
            <BarLink href="/history" icon={<History aria-hidden className="size-5" />}>
              History
            </BarLink>
          </nav>
        }
      />

      <main id="main" tabIndex={-1} className="focus:outline-none mx-auto flex w-full max-w-2xl flex-1 flex-col px-5 pb-6 pt-8">
        {empty ? (
          <section aria-labelledby="ask-heading" className="space-y-6">
            <div className="space-y-2">
              <h1 id="ask-heading" className="text-title font-bold tracking-[-0.015em] text-balance">
                {continueId ? 'What else would you like to know?' : 'What do you need help with?'}
              </h1>
              <p className="text-ink-2">Answers come only from your BCM-500 instruction manual.</p>
            </div>
            <div className="space-y-2.5">
              <p className="text-small font-bold text-ink-2">People often ask</p>
              <ul className="space-y-2.5">
                {EXAMPLES.map((ex) => (
                  <li key={ex}>
                    <button
                      type="button"
                      disabled={!ready}
                      onClick={() => ask(ex)}
                      className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-line-strong bg-sheet px-4 py-3 text-left hover:border-shell-2 disabled:opacity-60"
                    >
                      <span>{ex}</span>
                      <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-2" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        ) : (
          <section aria-label="Conversation" className="space-y-8">
            {state.turns.map((turn, i) => (
              <div key={i} className="space-y-4">
                <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-shell px-4 py-3 text-shell-ink">
                  <span className="sr-only">You asked: </span>
                  {turn.question}
                </p>
                {turn.stage === 'error' ? (
                  <>
                  {turn.notice?.level === 'urgent' && (
                    <p role="alert" className="rounded-xl border-2 border-zone-yellow bg-zone-yellow-tint px-4 py-3 text-[1.25rem] font-bold text-zone-yellow-ink">
                      {turn.notice.text}
                    </p>
                  )}
                  <ErrorCard
                    message={turn.error ?? 'Something went wrong.'}
                    onRetry={i === state.turns.length - 1 && !state.busy ? () => retry(turn.question) : undefined}
                  />
                  </>
                ) : turn.notice?.level === 'emergency' || turn.stage === 'done' ? (
                  <AnswerCard turn={turn} onAsk={state.busy ? undefined : ask} />
                ) : (
                  <>
                    {turn.notice?.level === 'urgent' && (
                      <p role="alert" className="rounded-xl border-2 border-zone-yellow bg-zone-yellow-tint px-4 py-3 text-[1.25rem] font-bold text-zone-yellow-ink">
                        {turn.notice.text}
                      </p>
                    )}
                    <Progress stage={turn.stage} />
                  </>
                )}
              </div>
            ))}
            <div ref={endRef} />
          </section>
        )}
      </main>

      <div className="sticky bottom-0 border-t border-line bg-ground/95 backdrop-blur-sm">
        <form
          className="mx-auto max-w-2xl space-y-1.5 px-5 pb-[max(env(safe-area-inset-bottom),0.625rem)] pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!over) ask(draft);
          }}
        >
          <label htmlFor="question" className="sr-only">
            Your question about the scale
          </label>
          <div className="flex items-end gap-2">
            <textarea
              id="question"
              ref={boxRef}
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (!over) ask(draft);
                }
              }}
              placeholder={state.busy ? 'Finding your answer…' : 'Ask about your scale'}
              disabled={state.busy || !ready}
              aria-describedby="question-help"
              className="min-h-14 flex-1 resize-none rounded-xl border-2 border-line-strong bg-sheet px-4 py-3 placeholder:text-ink-2 focus:border-shell-2 focus:outline-none disabled:bg-ground"
            />
            <button
              type="submit"
              disabled={state.busy || !ready || !draft.trim() || over}
              className="inline-flex min-h-14 items-center gap-2 rounded-xl bg-shell px-5 font-bold text-shell-ink hover:bg-shell-2 disabled:opacity-50"
            >
              <ArrowUp aria-hidden className="size-5" strokeWidth={2.5} />
              Ask
            </button>
          </div>
          <p id="question-help" className={`text-[0.9375rem] leading-snug ${over ? 'font-bold text-zone-red' : 'text-ink-2'}`}>
            {over
              ? `Please shorten your question (${draft.length.toLocaleString()} of ${MAX.toLocaleString()} characters).`
              : draft.length > MAX - 200
                ? `${(MAX - draft.length).toLocaleString()} characters left.`
                : "Please don't include your name or health details."}
          </p>
          <SafetyStrip />
        </form>
      </div>
    </>
  );
}
