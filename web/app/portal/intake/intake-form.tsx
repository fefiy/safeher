'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Check, Copy } from 'lucide-react';
import { FormError } from '@/components/ui/field';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import {
  ABUSE_TYPES,
  CONSENT_FIELDS,
  DEFAULT_CONSENT,
  INJURED_OPTIONS,
  NEED_OPTIONS,
  WHEN_OPTIONS,
  needsUrgentHealthCare,
  type ConsentField,
  type NeedOption,
} from '@/lib/referral';
import { cn } from '@/lib/utils';
import { createIntake, type IntakeInput } from '../actions';

type AbuseType = (typeof ABUSE_TYPES)[number];

const empty = () => ({
  inDanger: false,
  isMinor: false,
  abuseTypes: [] as AbuseType[],
  when: 'unknown' as (typeof WHEN_OPTIONS)[number],
  injured: 'unsure' as (typeof INJURED_OPTIONS)[number],
  needs: [] as NeedOption[],
  consent: {} as Partial<Record<NeedOption, ConsentField[]>>,
  description: '',
  consentConfirmed: false,
});

export function IntakeForm({ t, r }: { t: Dictionary['portal']['intake']; r: Dictionary['referral'] }) {
  const [f, setF] = useState(empty);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ code: string; linkCode: string } | null>(null);
  const [pending, start] = useTransition();
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const chip = (on: boolean) =>
    cn('rounded-2xl border px-3 py-2 text-sm font-medium', on ? 'border-brand bg-brand-soft text-ink' : 'border-line bg-surface text-ink hover:bg-surface-muted');

  if (done) {
    return (
      <div className="max-w-xl rounded-3xl border border-line bg-surface p-6">
        <h1 className="flex items-center gap-2 text-2xl font-semibold text-ink">
          <Check className="h-6 w-6 text-mint" aria-hidden="true" />
          {t.doneTitle}
        </h1>
        <p className="mt-2 text-sm text-ink-muted">{t.doneBody}</p>
        <dl className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-surface-muted p-4">
            <dt className="text-xs text-ink-muted">{r.result.code}</dt>
            <dd className="mt-1 font-mono text-xl font-semibold tracking-wider text-ink">{done.code}</dd>
          </div>
          <div className="rounded-2xl bg-peach-soft p-4">
            <dt className="text-xs text-ink-muted">{t.linkCode}</dt>
            <dd className="mt-1 flex items-center gap-2 font-mono text-xl font-semibold tracking-wider text-ink">
              {done.linkCode}
              <button type="button" aria-label="Copy" onClick={() => navigator.clipboard?.writeText(`${done.code} ${done.linkCode}`)} className="text-ink-muted hover:text-ink">
                <Copy className="h-4 w-4" />
              </button>
            </dd>
          </div>
        </dl>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href={`/portal/cases/${encodeURIComponent(done.code)}`} className="inline-flex h-11 items-center rounded-2xl bg-brand px-4 font-semibold text-brand-fg">
            {t.openCase}
          </Link>
          <button
            type="button"
            onClick={() => {
              setDone(null);
              setF(empty());
            }}
            className="inline-flex h-11 items-center rounded-2xl border border-line bg-surface px-4 font-semibold text-ink"
          >
            {t.another}
          </button>
        </div>
      </div>
    );
  }

  const urgent = needsUrgentHealthCare({ abuseTypes: f.abuseTypes, when: f.when });

  return (
    <form
      className="max-w-3xl space-y-8"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        if (f.abuseTypes.length === 0 || f.needs.length === 0) return setError(r.chooseOne);
        if (!f.consentConfirmed) return setError(t.consentConfirm);
        start(async () => {
          const res = await createIntake(f as IntakeInput);
          if (res.ok) setDone({ code: res.code, linkCode: res.linkCode });
          else setError(r.review.error);
        });
      }}
    >
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{t.title}</h1>
        <p className="mt-1 text-sm text-ink-muted">{t.lead}</p>
      </div>

      <fieldset>
        <legend className="font-semibold text-ink">{t.safety}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" aria-pressed={!f.inDanger} onClick={() => setF((f) => ({ ...f, inDanger: false }))} className={chip(!f.inDanger)}>{r.safety.yes}</button>
          <button type="button" aria-pressed={f.inDanger} onClick={() => setF((f) => ({ ...f, inDanger: true }))} className={chip(f.inDanger)}>{r.safety.no}</button>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={f.isMinor} onChange={(e) => setF((f) => ({ ...f, isMinor: e.target.checked }))} className="h-5 w-5 accent-[var(--primary)]" />
          {t.minor}
        </label>
      </fieldset>

      <fieldset>
        <legend className="font-semibold text-ink">{r.what.title}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {ABUSE_TYPES.map((a) => (
            <button key={a} type="button" aria-pressed={f.abuseTypes.includes(a)} onClick={() => setF((f) => ({ ...f, abuseTypes: toggle(f.abuseTypes, a) }))} className={chip(f.abuseTypes.includes(a))}>
              {r.what.options[a].label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-6 sm:grid-cols-2">
        <fieldset>
          <legend className="font-semibold text-ink">{r.when.title}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {WHEN_OPTIONS.map((w) => (
              <button key={w} type="button" aria-pressed={f.when === w} onClick={() => setF((f) => ({ ...f, when: w }))} className={chip(f.when === w)}>
                {r.when.options[w]}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="font-semibold text-ink">{r.injured.title}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {INJURED_OPTIONS.map((v) => (
              <button key={v} type="button" aria-pressed={f.injured === v} onClick={() => setF((f) => ({ ...f, injured: v }))} className={chip(f.injured === v)}>
                {r.injured.options[v]}
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      <fieldset>
        <legend className="font-semibold text-ink">{r.needs.title}</legend>
        {urgent && (
          <p className="mt-2 rounded-2xl bg-peach-soft px-3 py-2 text-sm text-ink">
            <strong>{r.needs.urgentTitle}.</strong> {r.needs.urgentBody.split('.')[0]}.
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          {NEED_OPTIONS.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={f.needs.includes(n)}
              onClick={() =>
                setF((f) => {
                  const needs = toggle(f.needs, n);
                  const consent = { ...f.consent };
                  if (needs.includes(n) && !consent[n]) consent[n] = [...DEFAULT_CONSENT[n]];
                  return { ...f, needs, consent };
                })
              }
              className={chip(f.needs.includes(n))}
            >
              {r.needs.options[n].label}
            </button>
          ))}
        </div>
      </fieldset>

      {f.needs.length > 0 && (
        <fieldset>
          <legend className="font-semibold text-ink">{r.consent.title}</legend>
          <div className="mt-2 space-y-2">
            {f.needs.map((n) => (
              <div key={n} className="rounded-2xl border border-line bg-surface p-3">
                <p className="text-sm font-semibold text-ink">{r.needs.options[n].label}</p>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                  {CONSENT_FIELDS.filter((x) => x !== 'name').map((field) => (
                    <label key={field} className="flex items-center gap-1.5 text-sm text-ink">
                      <input
                        type="checkbox"
                        checked={(f.consent[n] ?? []).includes(field)}
                        onChange={() => setF((f) => ({ ...f, consent: { ...f.consent, [n]: toggle(f.consent[n] ?? [], field) } }))}
                        className="h-4 w-4 accent-[var(--primary)]"
                      />
                      {r.consent.fields[field]}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </fieldset>
      )}

      <div>
        <label htmlFor="intake-story" className="font-semibold text-ink">{r.story.title}</label>
        <textarea
          id="intake-story"
          value={f.description}
          onChange={(e) => setF((f) => ({ ...f, description: e.target.value }))}
          rows={5}
          maxLength={5000}
          className="mt-2 block w-full rounded-2xl border border-line bg-surface p-3 text-ink"
        />
      </div>

      <label className="flex items-start gap-2 rounded-2xl bg-lavender-soft p-4 text-sm text-ink">
        <input type="checkbox" checked={f.consentConfirmed} onChange={(e) => setF((f) => ({ ...f, consentConfirmed: e.target.checked }))} className="mt-0.5 h-5 w-5 accent-[var(--primary)]" />
        {t.consentConfirm}
      </label>

      <FormError>{error}</FormError>
      <button type="submit" disabled={pending} className="h-12 w-full rounded-2xl bg-brand px-6 text-lg font-semibold text-brand-fg disabled:opacity-60 sm:w-auto">
        {t.submit}
      </button>
    </form>
  );
}
