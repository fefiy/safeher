'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { CONSENT_FIELDS, type ConsentField, type NeedOption } from '@/lib/referral';
import { cn } from '@/lib/utils';
import {
  addNeed,
  changeNeed,
  decideAccess,
  deleteVoiceNote,
  saveConsent,
  setCaseClosed,
  type ActionResult,
  type NeedAction,
} from '../actions';

type D = Dictionary['myCases']['detail'];

/** Runs a server action, shows a toast on failure and refreshes the page data. */
function useCaseAction(errorText: string) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<ActionResult>, onDone?: () => void) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(errorText);
      else onDone?.();
      router.refresh();
    });
  return { pending, run };
}

const btn = 'inline-flex h-9 items-center gap-1 rounded-xl px-3 text-sm font-semibold transition-opacity disabled:opacity-50';

export function NeedActions({ code, referralId, status, t, disabled }: { code: string; referralId: string; status: string; t: D; disabled?: boolean }) {
  const { pending, run } = useCaseAction(t.error);
  const act = (a: NeedAction) => run(() => changeNeed(code, referralId, a));
  if (disabled) return null;

  if (status === 'suggested') {
    return (
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={() => act('accept')} className={cn(btn, 'bg-brand text-brand-fg')}>
          {t.actions.accept}
        </button>
        <button type="button" disabled={pending} onClick={() => act('decline')} className={cn(btn, 'border border-line bg-surface text-ink')}>
          {t.actions.decline}
        </button>
      </div>
    );
  }
  if (['closed', 'declined', 'completed'].includes(status)) return null;

  return (
    <div className="flex flex-wrap gap-2" role="group">
      {status === 'paused' ? (
        <button type="button" disabled={pending} onClick={() => act('now')} className={cn(btn, 'bg-brand text-brand-fg')}>
          {t.actions.now}
        </button>
      ) : (
        <button type="button" disabled={pending} onClick={() => act('later')} className={cn(btn, 'border border-line bg-surface text-ink')}>
          {t.actions.later}
        </button>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (window.confirm(t.actions.confirmOff)) act('off');
        }}
        className={cn(btn, 'text-ink-muted hover:text-sos')}
      >
        {t.actions.off}
      </button>
      {pending && <Loader2 className="h-4 w-4 animate-spin self-center text-ink-muted" aria-hidden="true" />}
    </div>
  );
}

export function AddNeed({ code, options, t }: { code: string; options: Array<{ need: NeedOption; label: string }>; t: D }) {
  const { pending, run } = useCaseAction(t.error);
  const [need, setNeed] = useState<NeedOption | ''>(options[0]?.need ?? '');
  if (options.length === 0) return <p className="text-sm text-ink-muted">{t.addNone}</p>;
  return (
    <form
      className="flex flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (need) run(() => addNeed(code, need));
      }}
    >
      <label className="sr-only" htmlFor="add-need">
        {t.addTitle}
      </label>
      <select
        id="add-need"
        value={need}
        onChange={(e) => setNeed(e.target.value as NeedOption)}
        className="h-11 min-w-48 flex-1 rounded-2xl border border-line bg-surface px-3 text-base text-ink"
      >
        {options.map((o) => (
          <option key={o.need} value={o.need}>
            {o.label}
          </option>
        ))}
      </select>
      <button type="submit" disabled={pending} className="inline-flex h-11 items-center gap-1.5 rounded-2xl bg-brand px-4 font-semibold text-brand-fg disabled:opacity-60">
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t.addButton}
      </button>
    </form>
  );
}

export function ConsentEditor({
  code,
  need,
  label,
  initial,
  fieldLabels,
  t,
}: {
  code: string;
  need: NeedOption;
  label: string;
  initial: ConsentField[];
  fieldLabels: Record<ConsentField, string>;
  t: D;
}) {
  const { pending, run } = useCaseAction(t.error);
  const [fields, setFields] = useState<ConsentField[]>(initial);
  const dirty = fields.slice().sort().join() !== initial.slice().sort().join();
  return (
    <fieldset className="rounded-3xl border border-line bg-surface p-5">
      <legend className="px-1 font-semibold text-ink">{label}</legend>
      <div className="mt-1 grid gap-1 sm:grid-cols-2">
        {CONSENT_FIELDS.map((f) => (
          <label key={f} className="flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-surface-muted">
            <input
              type="checkbox"
              checked={fields.includes(f)}
              onChange={() => setFields((cur) => (cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f]))}
              className="h-5 w-5 accent-[var(--primary)]"
            />
            <span className="text-ink">{fieldLabels[f]}</span>
          </label>
        ))}
      </div>
      {fields.length === 0 && <p className="mt-2 text-xs text-ink-muted">{t.consentWithdrawn}</p>}
      {dirty && (
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => saveConsent(code, need, fields), () => toast.success(t.consentSaved))}
          className={cn(btn, 'mt-3 bg-brand text-brand-fg')}
        >
          {t.consentSave}
        </button>
      )}
    </fieldset>
  );
}

export function AccessDecision({ code, requestId, t }: { code: string; requestId: string; t: D }) {
  const { pending, run } = useCaseAction(t.error);
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={pending} onClick={() => run(() => decideAccess(code, requestId, true))} className={cn(btn, 'bg-brand text-brand-fg')}>
        {t.approve}
      </button>
      <button type="button" disabled={pending} onClick={() => run(() => decideAccess(code, requestId, false))} className={cn(btn, 'border border-line bg-surface text-ink')}>
        {t.deny}
      </button>
    </div>
  );
}

export function CloseCaseButton({ code, closed, t }: { code: string; closed: boolean; t: D }) {
  const { pending, run } = useCaseAction(t.error);
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (closed || window.confirm(t.confirmClose)) run(() => setCaseClosed(code, !closed));
      }}
      className={cn(
        'inline-flex h-11 items-center rounded-2xl px-4 font-semibold disabled:opacity-60',
        closed ? 'bg-brand text-brand-fg' : 'border border-line bg-surface text-ink hover:bg-surface-muted',
      )}
    >
      {closed ? t.reopen : t.close}
    </button>
  );
}

export function DeleteVoiceNote({ code, noteId, t }: { code: string; noteId: string; t: D }) {
  const { pending, run } = useCaseAction(t.error);
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (window.confirm(t.voiceConfirmDelete)) run(() => deleteVoiceNote(code, noteId));
      }}
      className={cn(btn, 'text-ink-muted hover:text-sos')}
    >
      <Trash2 className="h-4 w-4" aria-hidden="true" />
      {t.voiceDelete}
    </button>
  );
}
