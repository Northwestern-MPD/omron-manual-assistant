import Link from 'next/link';
import { CircleCheck, Info, OctagonAlert, TriangleAlert } from 'lucide-react';
import type { TriageLevel } from '@/lib/safety/levels';

export function TopBar({ action }: { action?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-10 bg-shell text-shell-ink">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-5 py-3">
        <Link href="/" className="flex min-w-0 flex-col leading-tight no-underline">
          <span className="whitespace-nowrap text-[1.3125rem] font-bold tracking-[-0.01em]">Ask My Scale</span>
          <span className="whitespace-nowrap text-[0.875rem] text-shell-ink-2">for the Omron BCM-500</span>
        </Link>
        {action}
      </div>
    </header>
  );
}

export function BarLink({ href, children, icon }: { href: string; children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-lg px-2.5 text-[1rem] font-bold text-shell-ink no-underline hover:bg-shell-2"
    >
      {icon}
      {children}
    </Link>
  );
}

export function SafetyStrip() {
  return (
    <p className="text-center text-[0.875rem] leading-snug text-ink-2">
      Emergency? <a href="tel:911" className="font-bold text-zone-red underline">Call 911</a>
      <span aria-hidden> · </span>Not medical advice<span aria-hidden> · </span>Not affiliated with Omron
    </p>
  );
}

/** Zones always pair colour with a shape and words, so they never rely on colour alone. */
export const ZONES: Record<TriageLevel, { label: string; detail: string; Icon: typeof CircleCheck; band: string; border: string; ink: string }> = {
  in_manual: {
    // Not called "green zone": an answer from the manual can still be a warning.
    label: 'From your manual',
    detail: 'Safety checked',
    Icon: CircleCheck,
    band: 'bg-zone-green-tint',
    border: 'border-zone-green',
    ink: 'text-zone-green',
  },
  urgent: {
    label: 'Yellow zone',
    detail: 'Call your doctor',
    Icon: TriangleAlert,
    band: 'bg-zone-yellow-tint',
    border: 'border-zone-yellow',
    ink: 'text-zone-yellow-ink',
  },
  emergency: {
    label: 'Red zone',
    detail: 'Call 911',
    Icon: OctagonAlert,
    band: 'bg-zone-red-tint',
    border: 'border-zone-red',
    ink: 'text-zone-red',
  },
  out_of_scope: {
    label: 'Not in the manual',
    detail: 'Who can help',
    Icon: Info,
    band: 'bg-care',
    border: 'border-line-strong',
    ink: 'text-care-ink',
  },
};

export function ZoneHeader({ level }: { level: TriageLevel }) {
  const z = ZONES[level];
  return (
    <div className={`flex items-center gap-2.5 px-5 py-3 ${z.band} ${z.ink}`}>
      <z.Icon aria-hidden className="size-6 shrink-0" strokeWidth={2.25} />
      <p className="text-[1.0625rem] font-bold">
        {z.label}
        <span className="font-normal"> · {z.detail}</span>
      </p>
    </div>
  );
}
