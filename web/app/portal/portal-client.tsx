'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import type { NeedOption } from '@/lib/referral';
import { demoSwitch, openByCode, takeCase } from './actions';

// The seeded test accounts (scripts/seed-demo.mjs).
const DEMO_ACCOUNTS = [
  'caseadmin@safeher.test',
  'health@safeher.test',
  'police@safeher.test',
  'lawyer@safeher.test',
  'counsellor@safeher.test',
  'partner@safeher.test',
  'admin@safeher.test',
];

export function DemoSwitcher({ t, current }: { t: Dictionary['portal']['demo']; current: string }) {
  const router = useRouter();
  const [email, setEmail] = useState(current);
  const [pending, start] = useTransition();
  return (
    <form
      className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-peach bg-peach-soft px-4 py-2 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await demoSwitch(email);
          if (!res.ok) toast.error(res.error);
          router.push('/portal');
          router.refresh();
        });
      }}
    >
      <label htmlFor="demo-role" className="font-medium text-ink">
        {t.label}
      </label>
      <select id="demo-role" value={email} onChange={(e) => setEmail(e.target.value)} className="h-9 rounded-xl border border-line bg-surface px-2">
        {DEMO_ACCOUNTS.map((a) => (
          <option key={a} value={a}>
            {a.split('@')[0]}
          </option>
        ))}
      </select>
      <button type="submit" disabled={pending} className="h-9 rounded-xl bg-peach px-3 font-semibold text-brand-fg disabled:opacity-60">
        {t.switch}
      </button>
      <span className="text-xs text-ink-muted">{t.note}</span>
    </form>
  );
}

/** Refresh the inbox when referrals change or a notification arrives (RLS-filtered). */
export function InboxRealtime({ userId }: { userId: string }) {
  const router = useRouter();
  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 400);
    };
    const channel = supabase
      .channel(`inbox-${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${userId}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'referrals' }, refresh)
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [userId, router]);
  return null;
}

export function OpenByCode({ t, needs }: { t: Dictionary['portal']['open']; needs: Array<{ need: NeedOption; label: string }> }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [need, setNeed] = useState<NeedOption | ''>('');
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="rounded-3xl border border-line bg-surface p-4"
      onSubmit={(e) => {
        e.preventDefault();
        setMessage(null);
        start(async () => {
          const res = await openByCode(code, need || null);
          if (res.ok && res.code) router.push(`/portal/cases/${encodeURIComponent(res.code)}`);
          else if (res.ok && res.requested) setMessage(t.requested);
          else setMessage(t.notAllowed);
        });
      }}
    >
      <h2 className="font-semibold text-ink">{t.title}</h2>
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <input
          aria-label={t.code}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="SS-0000-AB"
          className="h-11 rounded-2xl border border-line bg-surface px-3 font-mono uppercase"
        />
        <select aria-label={t.need} value={need} onChange={(e) => setNeed(e.target.value as NeedOption)} className="h-11 rounded-2xl border border-line bg-surface px-3">
          <option value="">{t.need}: {t.chooseNeed}</option>
          {needs.map((n) => (
            <option key={n.need} value={n.need}>
              {n.label}
            </option>
          ))}
        </select>
        <button type="submit" disabled={pending || !code.trim()} className="h-11 rounded-2xl bg-brand px-4 font-semibold text-brand-fg disabled:opacity-60">
          {t.submit}
        </button>
      </div>
      {message && <p className="mt-3 text-sm text-ink-muted" role="status">{message}</p>}
    </form>
  );
}

/** Take a case from the New tab. Fails cleanly when another case admin was faster. */
export function TakeCaseButton({ code, label, errors }: { code: string; label: string; errors: Dictionary['caseAdmin']['errors'] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await takeCase(code);
          if (res.ok) router.push(`/portal/cases/${encodeURIComponent(code)}`);
          else {
            toast.error(errors[res.error as keyof typeof errors] ?? errors.failed);
            router.refresh();
          }
        })
      }
      className="h-10 rounded-2xl bg-brand px-4 text-sm font-semibold text-brand-fg disabled:opacity-50"
    >
      {label}
    </button>
  );
}
