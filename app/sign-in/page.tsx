'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Mail, MailCheck } from 'lucide-react';
import { sendSignInLink } from '@/lib/supabase/browser';
import { SafetyStrip, TopBar } from '@/components/shell';

function SignInForm() {
  const params = useSearchParams();
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error' | 'link'>(params.get('error') ? 'link' : 'idle');

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState('sending');
    const { error } = await sendSignInLink(email.trim(), `${window.location.origin}/auth/callback`);
    setState(error ? 'error' : 'sent');
  }

  if (state === 'sent') {
    return (
      <section className="space-y-4 rounded-2xl border border-line bg-sheet px-5 py-6" role="status">
        <MailCheck aria-hidden className="size-9 text-zone-green" />
        <h1 className="text-title font-bold">Check your email</h1>
        <p>
          We sent a sign-in link to <strong>{email}</strong>. Open it on this phone to continue.
        </p>
        <p className="text-small text-ink-2">It can take a minute to arrive. Check your spam folder if you don't see it.</p>
        <button type="button" onClick={() => setState('idle')} className="min-h-11 font-bold text-shell-2 underline">
          Use a different email
        </button>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-title font-bold tracking-[-0.015em] text-balance">Help with your scale, from its manual</h1>
        <p className="text-ink-2">
          Ask how to set up and use your Omron BCM-500 Body Composition Monitor and Scale. Sign in so you can come back to your past questions.
        </p>
      </div>
      <form onSubmit={send} className="space-y-3 rounded-2xl border border-line bg-sheet px-5 py-5">
        <label htmlFor="email" className="block font-bold">
          Your email
        </label>
        <input
          id="email"
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="min-h-14 w-full rounded-xl border-2 border-line-strong bg-sheet px-4 focus:border-shell-2 focus:outline-none"
        />
        <p className="text-small text-ink-2">We'll email you a sign-in link. No password needed.</p>
        {state === 'link' && (
          <p role="alert" className="font-bold text-zone-red">
            That sign-in link didn't work. Each link works once and expires after an hour. Please ask for a new one.
          </p>
        )}
        {state === 'error' && (
          <p role="alert" className="font-bold text-zone-red">
            That didn't work. Please check your email address and try again.
          </p>
        )}
        <button
          type="submit"
          disabled={state === 'sending'}
          className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-shell px-5 font-bold text-shell-ink hover:bg-shell-2 disabled:opacity-60"
        >
          <Mail aria-hidden className="size-5" />
          {state === 'sending' ? 'Sending…' : 'Email me a sign-in link'}
        </button>
      </form>
    </section>
  );
}

export default function SignInPage() {
  return (
    <>
      <TopBar />
      <main id="main" tabIndex={-1} className="focus:outline-none mx-auto w-full max-w-2xl flex-1 px-5 pb-8 pt-8">
        <Suspense>
          <SignInForm />
        </Suspense>
      </main>
      <footer className="mx-auto w-full max-w-2xl px-5 pb-6">
        <SafetyStrip />
      </footer>
    </>
  );
}
