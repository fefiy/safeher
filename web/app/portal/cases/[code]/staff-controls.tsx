'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import type { NeedOption } from '@/lib/referral';
import { cn } from '@/lib/utils';
import { addNote, forwardReferral, setReferralStatus, suggestNeed, takeCase, type PortalResult } from '../../actions';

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
