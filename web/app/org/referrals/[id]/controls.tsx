'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import type { NeedOption } from '@/lib/referral';
import { cn } from '@/lib/utils';
import { referOnward, setOrgReferralStatus, type OrgResult } from '../../actions';

type O = Dictionary['org'];

const btn = 'inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm font-semibold disabled:opacity-50';
const input = 'w-full rounded-xl border border-line bg-surface px-3 py-2 text-ink';

function useRun(t: O) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<OrgResult>, ok?: () => void) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(t.errors[res.error] ?? t.errors.failed);
      else ok?.();
      router.refresh();
    });
  return { pending, run };
}

const NEXT: Record<string, string[]> = {
  sent: ['accepted', 'declined'],
  received: ['accepted', 'declined'],
  accepted: ['contacted', 'completed', 'not_reached', 'declined'],
  contacted: ['completed', 'not_reached'],
  not_reached: ['contacted', 'completed'],
};

export function StatusButtons({ referralId, status, t }: { referralId: string; status: string; t: O }) {
  const { pending, run } = useRun(t);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  const next = NEXT[status] ?? [];
  if (next.length === 0) return null;

  if (declining) {
    return (
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => setOrgReferralStatus(referralId, 'declined', reason), () => setDeclining(false));
        }}
      >
        <label className="block text-sm font-medium text-ink" htmlFor="decline-reason">
          {t.referral.declineReason}
        </label>
        <textarea id="decline-reason" required minLength={3} maxLength={500} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className={input} />
        <div className="flex gap-2">
          <button type="submit" disabled={pending || reason.trim().length < 3} className={cn(btn, 'bg-sos text-brand-fg')}>
            {t.referral.declineConfirm}
          </button>
          <button type="button" onClick={() => setDeclining(false)} className={cn(btn, 'border border-line bg-surface text-ink')}>
            {t.referral.cancel}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      {next.map((to, i) => (
        <button
          key={to}
          type="button"
          disabled={pending}
          onClick={() => (to === 'declined' ? setDeclining(true) : run(() => setOrgReferralStatus(referralId, to)))}
          className={cn(btn, i === 0 ? 'bg-brand text-brand-fg' : 'border border-line bg-surface text-ink')}
        >
          {t.referral.actions[to] ?? to}
        </button>
      ))}
    </div>
  );
}

export function OnwardForm({
  referralId,
  needs,
  t,
}: {
  referralId: string;
  needs: Array<{ need: NeedOption; label: string; services: Array<{ id: string; label: string; open24h: boolean }> }>;
  t: O;
}) {
  const { pending, run } = useRun(t);
  const [need, setNeed] = useState<NeedOption>(needs[0]?.need ?? 'health');
  const [serviceId, setServiceId] = useState('');
  const [reason, setReason] = useState('');
  const [urgent, setUrgent] = useState(false);
  const services = needs.find((n) => n.need === need)?.services ?? [];

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => referOnward(referralId, { need, serviceId, reason, urgent }),
          () => {
            toast.success(urgent ? t.onward.sentUrgent : t.onward.sent);
            setServiceId('');
            setReason('');
            setUrgent(false);
          },
        );
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium text-ink">
          {t.onward.need}
          <select
            value={need}
            onChange={(e) => {
              setNeed(e.target.value as NeedOption);
              setServiceId('');
            }}
            className={cn(input, 'mt-1 h-10 py-0')}
          >
            {needs.map((n) => (
              <option key={n.need} value={n.need}>
                {n.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-ink">
          {t.onward.service}
          <select required value={serviceId} onChange={(e) => setServiceId(e.target.value)} disabled={services.length === 0} className={cn(input, 'mt-1 h-10 py-0')}>
            <option value="">{services.length ? t.onward.chooseService : t.onward.noServices}</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
                {s.open24h ? ' · 24h' : ''}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block text-sm font-medium text-ink">
        {t.onward.reason}
        <textarea required minLength={3} maxLength={500} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={cn(input, 'mt-1')} />
      </label>
      <label className="flex items-start gap-2 text-sm text-ink">
        <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--sos)]" />
        <span>
          <span className="font-semibold">{t.onward.urgent}</span>
          {urgent && <span className="block text-xs text-ink-muted">{t.onward.urgentHint}</span>}
        </span>
      </label>
      <button
        type="submit"
        disabled={pending || !serviceId || reason.trim().length < 3}
        className={cn(btn, urgent ? 'bg-sos text-brand-fg' : 'bg-brand text-brand-fg')}
      >
        {urgent ? t.onward.submitUrgent : t.onward.submit}
      </button>
    </form>
  );
}
