'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { browserClient } from '@/lib/supabase/browser';
import { parseAuthHash } from '@/lib/supabase/hash';
import { SafetyStrip, TopBar } from '@/components/shell';

/** The emailed sign-in link lands here, in whatever browser opened it, and finishes signing in. */
export default function CallbackPage() {
  const router = useRouter();
  const [failed, setFailed] = useState<'expired' | 'missing' | null>(null);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('code');
    const result = parseAuthHash(window.location.hash);
    window.history.replaceState(null, '', window.location.pathname); // keep tokens out of history
    const done = ({ error }: { error: unknown }) => (error ? setFailed('expired') : router.replace('/'));
    if (result.ok) {
      browserClient().auth.setSession({ access_token: result.accessToken, refresh_token: result.refreshToken }).then(done);
    } else if (code) {
      // Older same-browser links.
      browserClient().auth.exchangeCodeForSession(code).then(done);
    } else {
      // Runs once on arrival: the link's result only exists in this browser's address bar.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFailed(result.reason);
    }
  }, [router]);

  return (
    <>
      <TopBar />
      <main id="main" tabIndex={-1} className="focus:outline-none mx-auto w-full max-w-2xl flex-1 px-5 pb-8 pt-8">
        {failed ? (
          <section role="alert" className="space-y-4 rounded-2xl border border-line bg-sheet px-5 py-6">
            <h1 className="text-title font-bold">That sign-in link didn’t work</h1>
            <p>Each link works once and expires after an hour. Please ask for a new one.</p>
            <Link href="/sign-in" className="inline-flex min-h-12 items-center rounded-xl bg-shell px-5 font-bold text-shell-ink no-underline hover:bg-shell-2">
              Get a new sign-in link
            </Link>
          </section>
        ) : (
          <p role="status" className="text-ink-2">Signing you in…</p>
        )}
      </main>
      <footer className="mx-auto w-full max-w-2xl px-5 pb-6">
        <SafetyStrip />
      </footer>
    </>
  );
}
