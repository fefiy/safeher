'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import type { NeedOption } from '@/lib/referral';
import { cn } from '@/lib/utils';
import {
  acknowledgeOnward,
  addNote,
  askConsent,
  declineOnward,
  forwardReferral,
  sendReferral,
  setReferralStatus,
  suggestNeed,
  takeCase,
  type PortalResult,
} from '../../actions';
import type { ReferralOption } from '@/lib/portal';

type D = Dictionary['portal']['case'];

function useRun(error: string) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<PortalResult>, done?: () => void) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(error);
      else done?.();
      router.refresh();
    });
  return { pending, run };
}

const btn = 'inline-flex h-9 items-center rounded-xl px-3 text-sm font-semibold disabled:opacity-50';

const NEXT: Record<string, Array<keyof D['actions']>> = {
  sent: ['accepted', 'declined'],
  received: ['accepted', 'declined'],
  accepted: ['contacted', 'completed', 'not_reached'],
  contacted: ['completed', 'not_reached'],
  not_reached: ['contacted', 'completed'],
};

export function ReferralButtons({ referralId, status, t }: { referralId: string; status: string; t: D }) {
  const { pending, run } = useRun(t.error);
  const next = NEXT[status] ?? [];
  if (next.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {next.map((to, i) => (
        <button
          key={to}
          type="button"
          disabled={pending}
          onClick={() => run(() => setReferralStatus(referralId, to))}
          className={cn(btn, i === 0 ? 'bg-brand text-brand-fg' : 'border border-line bg-surface text-ink')}
        >
          {t.actions[to]}
        </button>
      ))}
    </div>
  );
}

export function ForwardReferral({ referralId, options, t }: { referralId: string; options: Array<{ id: string; name: string }>; t: D }) {
  const { pending, run } = useRun(t.error);
  const [serviceId, setServiceId] = useState('');
  if (options.length === 0) return null;
  return (
    <form
      className="flex flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (serviceId) run(() => forwardReferral(referralId, serviceId));
      }}
    >
      <select aria-label={t.forward} value={serviceId} onChange={(e) => setServiceId(e.target.value)} className="h-9 min-w-40 rounded-xl border border-line bg-surface px-2 text-sm">
        <option value="">{t.forward}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
      <button type="submit" disabled={pending || !serviceId} className={cn(btn, 'border border-line bg-surface text-ink')}>
        {t.forwardButton}
      </button>
    </form>
  );
}

export function SuggestNeed({ code, options, t }: { code: string; options: Array<{ need: NeedOption; label: string }>; t: D }) {
  const { pending, run } = useRun(t.error);
  const [need, setNeed] = useState<NeedOption | ''>(options[0]?.need ?? '');
  if (options.length === 0) return null;
  return (
    <form
      className="flex flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (need) run(() => suggestNeed(code, need));
      }}
    >
      <select aria-label={t.suggestTitle} value={need} onChange={(e) => setNeed(e.target.value as NeedOption)} className="h-10 min-w-48 flex-1 rounded-xl border border-line bg-surface px-2">
        {options.map((o) => (
          <option key={o.need} value={o.need}>
            {o.label}
          </option>
        ))}
      </select>
      <button type="submit" disabled={pending} className={cn(btn, 'h-10 bg-brand text-brand-fg')}>
        {t.suggestButton}
      </button>
    </form>
  );
}

export function TakeCase({ code, t }: { code: string; t: D }) {
  const { pending, run } = useRun(t.error);
  return (
    <button type="button" disabled={pending} onClick={() => run(() => takeCase(code))} className={cn(btn, 'h-10 bg-brand text-brand-fg')}>
      {t.take}
    </button>
  );
}

export function NoteForm({ code, t }: { code: string; t: D }) {
  const { pending, run } = useRun(t.error);
  const [body, setBody] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (body.trim()) run(() => addNote(code, body), () => setBody(''));
      }}
    >
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={3}
        maxLength={4000}
        placeholder={t.notePlaceholder}
        aria-label={t.notesTitle}
        className="block w-full rounded-2xl border border-line bg-surface p-3 text-sm text-ink"
      />
      <button type="submit" disabled={pending || !body.trim()} className={cn(btn, 'mt-2 bg-brand text-brand-fg')}>
        {t.addNote}
      </button>
    </form>
  );
}

type CA = Dictionary['caseAdmin'];

function useCaseAdminRun(errors: CA['errors']) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<PortalResult>, ok?: string) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(errors[res.error as keyof CA['errors']] ?? errors.failed);
      else if (ok) toast.success(ok);
      router.refresh();
    });
  return { pending, run };
}

/**
 * One need on the case admin's plan: pick a verified organisation, check her consent,
 * then Send (or ask her for consent first).
 */
export function SendNeed({
  code,
  need,
  referralId,
  currentServiceId,
  options,
  consented,
  canAsk,
  sendLabel,
  t,
}: {
  code: string;
  need: NeedOption;
  referralId: string | null;
  currentServiceId: string | null;
  options: ReferralOption[];
  consented: boolean;
  canAsk: boolean;
  sendLabel: string;
  t: CA;
}) {
  const { pending, run } = useCaseAdminRun(t.errors);
  const [serviceId, setServiceId] = useState(
    currentServiceId && options.some((o) => o.id === currentServiceId) ? currentServiceId : '',
  );
  const p = t.plan;
  if (options.length === 0) return <p className="text-sm text-ink-muted">{p.noOrgs}</p>;
  return (
    <div className="space-y-2">
      <select
        aria-label={p.chooseOrg}
        value={serviceId}
        onChange={(e) => setServiceId(e.target.value)}
        className="h-10 w-full rounded-xl border border-line bg-surface px-2 text-sm"
      >
        <option value="">{p.chooseOrg}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.open24h ? `${p.open24h} · ` : ''}
            {o.name}
            {o.orgName && o.orgName !== o.name ? ` — ${o.orgName}` : ''}
          </option>
        ))}
      </select>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending || !consented || !serviceId}
          title={consented ? undefined : p.noConsent}
          onClick={() => run(() => sendReferral(code, need, serviceId, referralId), p.sent)}
          className={cn(btn, 'bg-brand text-brand-fg')}
        >
          {sendLabel}
        </button>
        {!consented && canAsk && (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => askConsent(code, need), p.asked)}
            className={cn(btn, 'border border-line bg-surface text-ink')}
          >
            {p.askConsent}
          </button>
        )}
      </div>
      {!consented && <p className="text-xs text-ink-muted">{p.noConsent}</p>}
    </div>
  );
}

export function DeclineOnward({ code, referralId, t }: { code: string; referralId: string; t: CA }) {
  const { pending, run } = useCaseAdminRun(t.errors);
  return (
    <button type="button" disabled={pending} onClick={() => run(() => declineOnward(code, referralId))} className={cn(btn, 'border border-line bg-surface text-ink')}>
      {t.plan.decline}
    </button>
  );
}

export function AcknowledgeOnward({ code, referralId, t }: { code: string; referralId: string; t: CA }) {
  const { pending, run } = useCaseAdminRun(t.errors);
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => run(() => acknowledgeOnward(code, referralId), t.plan.acknowledged)}
      className={cn(btn, 'bg-sos text-brand-fg')}
    >
      {t.plan.acknowledge}
    </button>
  );
}
