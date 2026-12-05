// Her case page (layout only; data comes from getMyCase).
import Link from 'next/link';
import { ArrowLeft, Eye, Mic, Phone, Radio } from 'lucide-react';
import { PRIORITY_BADGE, statusBadge } from '@/components/cases/badges';
import { Countdown } from '@/components/cases/countdown';
import { LANGUAGES } from '@/lib/i18n/dictionaries';
import type { CaseDetail } from '@/lib/my-cases';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import type { Language } from '@/lib/types';
import { NEED_OPTIONS, type NeedOption } from '@/lib/referral';
import { telUrl } from '@/lib/service-links';
import { cn } from '@/lib/utils';
import {
  AccessDecision,
  AddNeed,
  CloseCaseButton,
  ConsentEditor,
  DeleteVoiceNote,
  NeedActions,
} from './case-controls';
import { RealtimeRefresh } from '@/components/cases/realtime-refresh';
import { Thread } from '@/components/cases/thread';

const FINISHED = ['closed', 'declined', 'completed'];

function stillOpen(deadline: string | null): string | null {
  return deadline && new Date(deadline).getTime() > Date.now() ? deadline : null;
}

export function CaseView({ c, t, locale }: { c: CaseDetail; t: Dictionary; locale: Language }) {
  const m = t.myCases;
  const d = m.detail;
  const needLabel = (n: NeedOption | null) => (n ? t.referral.needs.options[n as keyof typeof t.referral.needs.options]?.label ?? n : '—');
  const statusLabel = (s: string) =>
    (d.statusForHer as Record<string, string>)[s] ?? (t.referral.result.status as Record<string, string>)[s] ?? s;
  const when = (iso: string) =>
    new Date(iso).toLocaleString(locale === 'en' ? 'en-GB' : locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  const activeNeeds = new Set(c.plan.filter((p) => !FINISHED.includes(p.status)).map((p) => p.need));
  const addOptions = NEED_OPTIONS.filter((n) => !activeNeeds.has(n)).map((n) => ({ need: n, label: needLabel(n) }));
  // Every open need, suggested ones too: her consent is what lets the case worker send it.
  const consentNeeds = Array.from(new Set(c.plan.filter((p) => p.need && !FINISHED.includes(p.status)).map((p) => p.need as NeedOption)));
  const pending = c.accessRequests.filter((r) => r.status === 'pending');
  const decided = c.accessRequests.filter((r) => r.status !== 'pending');
  const deadline = c.closed ? null : stillOpen(c.healthDeadline);
  const eventText = (type: string, data: Record<string, unknown>) => {
    const tpl = (d.events as Record<string, string>)[type] ?? d.events.other;
    return tpl.replace('{need}', needLabel((data.need as NeedOption) ?? null)).replace('{status}', statusLabel(String(data.status ?? '')));
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <RealtimeRefresh reportId={c.id} />
      <Link href="/my-cases" className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {d.back}
      </Link>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <h1 className="font-mono text-3xl font-semibold tracking-wider text-ink">{c.code}</h1>
        {!c.closed && <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', PRIORITY_BADGE[c.priority])}>{m.priority[c.priority]}</span>}
        <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', c.closed ? 'bg-surface-muted text-ink-muted' : 'bg-lavender-soft text-ink')}>
          {c.closed ? m.closed : m.open}
        </span>
      </div>
      <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-muted">
        <Radio className="h-3.5 w-3.5" aria-hidden="true" />
        {m.opened.replace('{date}', when(c.createdAt))} · {d.live}
      </p>

      {c.closed && <p className="mt-6 rounded-2xl bg-surface-muted px-4 py-3 text-sm text-ink">{d.closedBanner}</p>}

      {deadline && (
        <section className="mt-6 rounded-3xl bg-sos-soft p-5">
          <h2 className="font-semibold text-sos">{t.referral.result.criticalTitle}</h2>
          <p className="mt-1 text-sm text-ink">{t.referral.result.criticalBody}</p>
          <div className="mt-3">
            <Countdown deadline={deadline} template={t.referral.result.hours} label={t.referral.result.timeLeft} />
          </div>
        </section>
      )}

      {/* Plan */}
      <section className="mt-10">
        <h2 className="text-xl font-semibold text-ink">{d.planTitle}</h2>
        <p className="mt-1 text-sm text-ink-muted">{d.planLead}</p>
        <ul className="mt-4 space-y-3">
          {c.plan.map((p) => (
            <li
              key={p.id}
              className={cn('rounded-3xl border bg-surface p-5', p.status === 'suggested' ? 'border-lavender' : 'border-line', FINISHED.includes(p.status) && 'opacity-70')}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{needLabel(p.need)}</p>
                  {p.status === 'suggested' && p.addedBy !== 'survivor' && (
                    <p className="text-xs font-medium text-lavender">{d.suggestedBy[p.addedBy]}</p>
                  )}
                  <p className="mt-0.5 text-sm text-ink-muted">{p.service?.name ?? d.noService}</p>
                  <p className="text-xs text-ink-muted">{d.lastUpdate.replace('{date}', when(p.updatedAt))}</p>
                </div>
                <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold', p.priority === 'critical' && !FINISHED.includes(p.status) ? 'bg-sos-soft text-sos' : statusBadge(p.status))}>
                  {statusLabel(p.status)}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <NeedActions code={c.code} referralId={p.id} status={p.status} t={d} disabled={c.closed} />
                {p.service?.phone && !FINISHED.includes(p.status) && (
                  <a href={telUrl(p.service.phone)} className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
                    <Phone className="h-4 w-4" aria-hidden="true" />
                    {t.services.call}
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
        {!c.closed && (
          <div className="mt-4 rounded-3xl bg-surface-muted p-5">
            <h3 className="mb-3 font-semibold text-ink">{d.addTitle}</h3>
            <AddNeed code={c.code} options={addOptions} t={d} />
          </div>
        )}
      </section>

      {/* Access requests */}
      {(pending.length > 0 || decided.length > 0) && (
        <section className="mt-10">
          <h2 className="text-xl font-semibold text-ink">{d.accessTitle}</h2>
          <p className="mt-1 text-sm text-ink-muted">{d.accessLead}</p>
          <ul className="mt-4 space-y-3">
            {[...pending, ...decided].map((r) => (
              <li key={r.id} className={cn('rounded-3xl border p-5', r.status === 'pending' ? 'border-peach bg-peach-soft' : 'border-line bg-surface')}>
                <p className="text-ink">{d.accessFrom.replace('{org}', r.org ?? d.unknownOrg).replace('{need}', needLabel(r.need))}</p>
                <p className="text-xs text-ink-muted">{when(r.createdAt)}</p>
                <div className="mt-3">
                  {r.status === 'pending' ? (
                    <AccessDecision code={c.code} requestId={r.id} t={d} />
                  ) : (
                    <span className="text-sm font-medium text-ink-muted">{(d.accessDecided as Record<string, string>)[r.status] ?? r.status}</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Messages with her case worker (never the organisation threads) */}
      <section id="messages" className="mt-10">
        <h2 className="text-xl font-semibold text-ink">{t.caseAdmin.survivor.messagesTitle}</h2>
        <p className="mb-3 mt-1 text-sm text-ink-muted">{t.caseAdmin.survivor.messagesLead}</p>
        <Thread reportId={c.id} referralId={null} />
      </section>

      {/* Consent */}
      {consentNeeds.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xl font-semibold text-ink">{d.consentTitle}</h2>
          <p className="mt-1 text-sm text-ink-muted">{d.consentLead}</p>
          <div className="mt-4 space-y-3">
            {consentNeeds.map((n) => (
              <ConsentEditor
                key={`${n}-${(c.consents[n] ?? []).join()}`}
                code={c.code}
                need={n}
                label={needLabel(n)}
                initial={c.consents[n] ?? []}
                fieldLabels={t.referral.consent.fields}
                t={d}
              />
            ))}
          </div>
        </section>
      )}

      {/* Voice recordings */}
      {c.voiceNotes.length > 0 && (
        <section className="mt-10">
          <h2 className="flex items-center gap-2 text-xl font-semibold text-ink">
            <Mic className="h-5 w-5 text-brand" aria-hidden="true" />
            {d.voiceTitle}
          </h2>
          <ul className="mt-4 space-y-3">
            {c.voiceNotes.map((v) => (
              <li key={v.id} className="rounded-3xl border border-line bg-surface p-5">
                <p className="text-xs text-ink-muted">
                  {when(v.createdAt)} · {LANGUAGES.find((l) => l.code === v.language)?.label ?? v.language}
                </p>
                {v.url && <audio controls preload="none" src={v.url} className="mt-2 w-full" />}
                <p className="mt-3 whitespace-pre-wrap text-ink" lang={v.language}>
                  {v.transcript}
                </p>
                {v.transcriptEn && v.language !== 'en' && (
                  <div className="mt-3 rounded-2xl bg-surface-muted p-3">
                    <p className="text-xs font-medium text-ink-muted">{d.voiceEnglish}</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{v.transcriptEn}</p>
                  </div>
                )}
                <div className="mt-2">
                  <DeleteVoiceNote code={c.code} noteId={v.id} t={d} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Who opened my case */}
      <section className="mt-10">
        <h2 className="flex items-center gap-2 text-xl font-semibold text-ink">
          <Eye className="h-5 w-5 text-brand" aria-hidden="true" />
          {d.logTitle}
        </h2>
        {c.accessLog.length === 0 ? (
          <p className="mt-2 text-sm text-ink-muted">{d.logEmpty}</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-3xl border border-line bg-surface">
            {c.accessLog.map((l, i) => (
              <li key={i} className="flex justify-between gap-3 px-5 py-3 text-sm">
                <span className="text-ink">
                  {d.logRow.replace('{org}', l.org ?? d.unknownOrg).replace('{role}', l.role ? (d.roles as Record<string, string>)[l.role] ?? l.role : '—')}
                </span>
                <span className="shrink-0 text-ink-muted">{when(l.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Timeline */}
      <section className="mt-10">
        <h2 className="text-xl font-semibold text-ink">{d.timelineTitle}</h2>
        <ol className="mt-4 space-y-3 border-l-2 border-line pl-5">
          {c.events.map((e) => (
            <li key={e.id} className="relative">
              <span className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-surface bg-brand" aria-hidden="true" />
              <p className="text-sm text-ink">{eventText(e.type, e.data)}</p>
              <p className="text-xs text-ink-muted">{when(e.at)}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Close / reopen */}
      <section className="mt-12 rounded-3xl border border-line bg-surface p-6">
        <h2 className="font-semibold text-ink">{c.closed ? d.reopen : d.closeTitle}</h2>
        {!c.closed && <p className="mt-1 text-sm text-ink-muted">{d.closeBody}</p>}
        <div className="mt-4">
          <CloseCaseButton code={c.code} closed={c.closed} t={d} />
        </div>
      </section>
    </div>
  );
}
