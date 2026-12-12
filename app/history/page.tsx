'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, LogOut, MessageCircleQuestion, Trash2 } from 'lucide-react';
import { browserClient } from '@/lib/supabase/browser';
import { BarLink, SafetyStrip, TopBar } from '@/components/shell';

interface Conversation {
  id: string;
  titleRedacted: string;
  lastActiveAt: string;
}

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function HistoryPage() {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<Conversation[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);

  useEffect(() => {
    fetch('/api/conversations')
      .then((r) => (r.status === 401 ? (router.replace('/sign-in'), null) : r.ok ? r.json() : Promise.reject()))
      .then((body) => body && setItems(body.conversations))
      .catch(() => setFailed(true));
  }, [router]);

  async function deleteAll() {
    setDeleting(true);
    const res = await fetch('/api/conversations', { method: 'DELETE' }).catch(() => null);
    setDeleting(false);
    dialogRef.current?.close();
    if (res?.ok) {
      setItems([]);
      setDeleted(true);
    } else setFailed(true);
  }

  async function signOut() {
    await browserClient().auth.signOut();
    router.replace('/sign-in');
  }

  return (
    <>
      <TopBar action={<BarLink href="/" icon={<MessageCircleQuestion aria-hidden className="size-5" />}>Ask</BarLink>} />
      <main id="main" tabIndex={-1} className="focus:outline-none mx-auto w-full max-w-2xl flex-1 space-y-6 px-5 pb-8 pt-8">
        <div className="space-y-2">
          <h1 className="text-title font-bold tracking-[-0.015em]">Your past questions</h1>
          <p className="text-ink-2">Saved with personal and health details removed.</p>
        </div>

        {deleted && (
          <p role="status" className="rounded-xl border-2 border-zone-green bg-zone-green-tint px-4 py-3 font-bold text-zone-green">
            Your history has been deleted.
          </p>
        )}
        {failed && (
          <p role="alert" className="rounded-xl border-2 border-line-strong bg-sheet px-4 py-3">
            We couldn’t load or change your history. Please try again.
          </p>
        )}

        {items === null && !failed && <p className="text-ink-2" role="status">Loading…</p>}

        {items?.length === 0 && !deleted && (
          <div className="space-y-4 rounded-2xl border border-line bg-sheet px-5 py-6">
            <p>You haven’t asked anything yet.</p>
            <Link href="/" className="inline-flex min-h-12 items-center rounded-xl bg-shell px-5 font-bold text-shell-ink no-underline hover:bg-shell-2">
              Ask a question
            </Link>
          </div>
        )}

        {!!items?.length && (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-sheet">
            {items.map((c) => (
              <li key={c.id}>
                <Link href={`/history/${c.id}`} className="flex min-h-16 items-center justify-between gap-3 px-5 py-3 text-ink no-underline hover:bg-ground">
                  <span className="min-w-0">
                    <span className="line-clamp-2 font-bold">{c.titleRedacted}</span>
                    <span className="block text-small text-ink-2">{when(c.lastActiveAt)}</span>
                  </span>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-2" />
                </Link>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap gap-3 border-t border-line pt-6">
          {!!items?.length && (
            <button
              type="button"
              onClick={() => dialogRef.current?.showModal()}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl border-2 border-zone-red bg-sheet px-4 font-bold text-zone-red hover:bg-zone-red-tint"
            >
              <Trash2 aria-hidden className="size-5" /> Delete all history
            </button>
          )}
          <button
            type="button"
            onClick={signOut}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl border-2 border-line-strong bg-sheet px-4 font-bold text-ink hover:border-ink-2"
          >
            <LogOut aria-hidden className="size-5" /> Sign out
          </button>
        </div>
      </main>
      <footer className="mx-auto w-full max-w-2xl px-5 pb-6">
        <SafetyStrip />
      </footer>

      <dialog
        ref={dialogRef}
        aria-labelledby="delete-title"
        className="m-auto w-[min(32rem,calc(100%-2.5rem))] rounded-2xl border-2 border-zone-red bg-sheet p-0 text-ink backdrop:bg-ink/50"
      >
        <div className="space-y-4 px-5 py-6">
          <h2 id="delete-title" className="text-[1.5rem] font-bold">
            Delete all your history?
          </h2>
          <p>This removes every past question and answer, here and on the AI service. It can’t be undone.</p>
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <button
              type="button"
              onClick={deleteAll}
              disabled={deleting}
              className="min-h-14 flex-1 rounded-xl bg-zone-red px-5 font-bold text-white hover:brightness-110 disabled:opacity-60"
            >
              {deleting ? 'Deleting…' : 'Yes, delete everything'}
            </button>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="min-h-14 flex-1 rounded-xl border-2 border-line-strong bg-sheet px-5 font-bold"
            >
              Keep my history
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
