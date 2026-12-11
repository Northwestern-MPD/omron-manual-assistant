'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, Building2, Mail, OctagonAlert, ShieldCheck, Trash2 } from 'lucide-react';
import { SafetyStrip, TopBar } from '@/components/shell';

const POINTS = [
  { Icon: BookOpen, text: "This assistant answers questions about using your Omron BCM-500 scale, from its manual. It can't give medical advice." },
  {
    Icon: ShieldCheck,
    text: "We save your past questions and answers so you can come back to them. Before saving, we remove personal and health details. Please don't type your name, contact details or health information.",
  },
  { Icon: Mail, text: 'To sign you in, we store your email address.' },
  { Icon: Building2, text: 'Your messages are processed by Anthropic, the company that makes Claude, to write answers.' },
  { Icon: Trash2, text: 'You can delete your history at any time.' },
  { Icon: OctagonAlert, text: 'In an emergency, call 911.' },
];

export default function PrivacyPage() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  async function accept() {
    setSaving(true);
    const res = await fetch('/api/privacy-ack', { method: 'POST' }).catch(() => null);
    if (res?.status === 401) return router.replace('/sign-in');
    if (res?.ok) return router.replace('/');
    setSaving(false);
    setFailed(true);
  }

  return (
    <>
      <TopBar />
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pb-8 pt-8">
        <section className="space-y-6" aria-labelledby="privacy-heading">
          <div className="space-y-2">
            <h1 id="privacy-heading" className="text-title font-bold tracking-[-0.015em]">
              Before you start
            </h1>
            <p className="text-ink-2">Please read how this app works and what it keeps.</p>
          </div>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-sheet">
            {POINTS.map(({ Icon, text }) => (
              <li key={text} className="grid grid-cols-[1.75rem_1fr] gap-3 px-5 py-4">
                <Icon aria-hidden className="mt-0.5 size-6 text-shell-2" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
          <p className="text-small text-ink-2">
            Ask My Scale is an independent class project. It is not made by, endorsed by or affiliated with Omron.
          </p>
          {failed && (
            <p role="alert" className="font-bold text-zone-red">
              We couldn't save that. Please try again.
            </p>
          )}
          <button
            type="button"
            onClick={accept}
            disabled={saving}
            className="min-h-14 w-full rounded-xl bg-shell px-5 font-bold text-shell-ink hover:bg-shell-2 disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'I understand, continue'}
          </button>
        </section>
      </main>
      <footer className="mx-auto w-full max-w-2xl px-5 pb-6">
        <SafetyStrip />
      </footer>
    </>
  );
}
