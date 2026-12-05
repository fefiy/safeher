// Staff view of one case. Only shows what get_case_for_staff returned for this person.
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, Baby, Mic, Phone, ShieldAlert } from 'lucide-react';
import { PRIORITY_BADGE, statusBadge } from '@/components/cases/badges';
import { Countdown } from '@/components/cases/countdown';
import { RealtimeRefresh } from '@/components/cases/realtime-refresh';
import { Thread } from '@/components/cases/thread';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { LANGUAGES } from '@/lib/i18n/dictionaries';
import type { ReferralOption, StaffCase } from '@/lib/portal';
import { NEED_OPTIONS, NEED_SERVICE_TYPES, type NeedOption } from '@/lib/referral';
import { telUrl } from '@/lib/service-links';
import type { Language, PublicService, UserRole } from '@/lib/types';
import { cn } from '@/lib/utils';
import { CaseAdminPlan } from './case-admin-plan';
import { ForwardReferral, NoteForm, ReferralButtons, SuggestNeed, TakeCase } from './staff-controls';

const FINISHED = ['closed', 'declined', 'completed'];

function stillOpen(deadline: string | null) {
  return deadline && new Date(deadline).getTime() > Date.now() ? deadline : null;
}

export function StaffCaseView({
  c,
  t,
  locale,
  role,
  services,
  hasOrg,
  options,
}: {
  c: StaffCase;
  t: Dictionary;
  locale: Language;
  role: UserRole;
  services: PublicService[];
  hasOrg: boolean;
  /** Case admins only: where each need may be sent. */
  options: Record<NeedOption, ReferralOption[]> | null;
}) {
  const p = t.portal.case;
  const needLabel = (n: string | null) => (n ? (t.referral.needs.options as Record<string, { label: string }>)[n]?.label ?? n : '—');
  const statusLabel = (s: string) => (t.referral.result.status as Record<string, string>)[s] ?? s;
  const when = (iso: string) =>
    new Date(iso).toLocaleString(locale === 'en' ? 'en-GB' : locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const shared = (f: string) => c.fullAccess || c.fields.includes(f as never);
  const deadline = c.closed ? null : stillOpen(c.healthDeadline);
  const active = new Set(c.plan.filter((x) => !FINISHED.includes(x.status)).map((x) => x.need));
  const suggestOptions = NEED_OPTIONS.filter((n) => !active.has(n)).map((n) => ({ need: n as NeedOption, label: needLabel(n) }));
  const eventText = (type: string, data: Record<string, unknown>) => {
    const tpl =
      (p.events as Record<string, string>)[type] ?? (t.myCases.detail.events as Record<string, string>)[type] ?? t.myCases.detail.events.other;
    return tpl.replace('{need}', needLabel((data.need as string) ?? null)).replace('{status}', statusLabel(String(data.status ?? '')));
  };

  const field = (label: string, field: string, children: React.ReactNode) => (
    <div key={field} className="py-3">
      <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</dt>
      <dd className="mt-0.5 text-ink">{shared(field) ? children : <span className="text-sm italic text-ink-muted">{p.notShared}</span>}</dd>
    </div>
  );

  return (
    <div>
      <RealtimeRefresh reportId={c.id} />
      <Link href="/portal" className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {p.back}
      </Link>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-mono text-2xl font-semibold tracking-wider text-ink">{c.code}</h1>
          <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', PRIORITY_BADGE[c.priority])}>{t.myCases.priority[c.priority]}</span>
          <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs text-ink-muted">{c.fullAccess ? p.fullAccess : p.limitedAccess}</span>
        </div>
        {role === 'case_manager' &&
          (c.assignedToMe ? (
            <span className="rounded-full bg-brand-soft px-3 py-1 text-sm font-medium text-brand">{p.taken}</span>
          ) : c.unassigned ? (
            <TakeCase code={c.code} t={p} />
          ) : null)}
      </div>
      <p className="mt-1 text-sm text-ink-muted">
        {when(c.createdAt)}
        {!c.linked && ` · ${p.walkIn}`}
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {c.inDanger && (
          <span className="inline-flex items-center gap-1.5 rounded-2xl bg-sos px-3 py-1.5 text-sm font-semibold text-brand-fg">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            {p.inDanger}
          </span>
        )}
        {c.isMinor && (
          <span className="inline-flex items-center gap-1.5 rounded-2xl bg-peach px-3 py-1.5 text-sm font-semibold text-brand-fg">
            <Baby className="h-4 w-4" aria-hidden="true" />
            {p.minor}
          </span>
        )}
      </div>

      {deadline && (
        <div className="mt-4 rounded-3xl bg-sos-soft p-4">
          <p className="flex items-center gap-1.5 font-semibold text-sos">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            {t.portal.inbox.health72}
          </p>
          <div className="mt-2 max-w-xs">
            <Countdown deadline={deadline} template={t.referral.result.hours} label={t.referral.result.timeLeft} />
          </div>
        </div>
      )}

      <div className={cn('mt-8 grid gap-8', options ? 'lg:grid-cols-2 xl:grid-cols-[1fr_1.15fr_1fr]' : 'lg:grid-cols-[1fr_1.1fr]')}>
        {/* What she shared */}
        <section>
          <h2 className="text-lg font-semibold text-ink">{p.details}</h2>
          <dl className="mt-2 divide-y divide-line rounded-3xl border border-line bg-surface px-5">
            {field(p.name, "name", <>{c.fullName || '—'}</>)}
            {field(p.what, "what_happened", <>
              {(c.abuseTypes ?? []).map((a) => (t.referral.what.options as Record<string, { label: string }>)[a]?.label ?? a).join(', ') || '—'}
            </>)}
            {field(p.when, "when", <>
              {c.occurredUnknown ? p.unknownTime : c.occurredAt ? `≈ ${when(c.occurredAt)}` : '—'}
            </>)}
            {field(p.injured, "injuries", <>
              {c.injured ? (t.referral.injured.options as Record<string, string>)[c.injured] ?? c.injured : '—'}
            </>)}
            {field(p.story, "description", <>
              <span className="whitespace-pre-wrap">{c.description || '—'}</span>
            </>)}
          </dl>

          {c.voiceNotes.length > 0 && (
            <div className="mt-4 space-y-3">
              <h3 className="flex items-center gap-1.5 font-semibold text-ink">
                <Mic className="h-4 w-4 text-brand" aria-hidden="true" />
                {p.voice}
              </h3>
              {c.voiceNotes.map((v) => (
                <div key={v.id} className="rounded-3xl border border-line bg-surface p-4">
                  <p className="text-xs text-ink-muted">
                    {when(v.createdAt)} · {LANGUAGES.find((l) => l.code === v.language)?.label ?? v.language}
                  </p>
                  {v.url && <audio controls preload="none" src={v.url} className="mt-2 w-full" />}
                  <p className="mt-2 whitespace-pre-wrap text-ink" lang={v.language}>{v.transcript}</p>
                  {v.transcriptEn && v.language !== 'en' && (
                    <div className="mt-2 rounded-2xl bg-surface-muted p-3">
                      <p className="text-xs font-medium text-ink-muted">{p.english}</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{v.transcriptEn}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {options ? (
          <>
            <CaseAdminPlan c={c} t={t} options={options} when={when} />
            {/* Survivor thread */}
            <section className="lg:col-span-2 xl:col-span-1">
              <h2 className="text-lg font-semibold text-ink">{t.caseAdmin.survivorThread.title}</h2>
              {c.linked ? (
                <>
                  <p className="mb-3 text-xs text-ink-muted">{t.caseAdmin.survivorThread.hint}</p>
                  <Thread reportId={c.id} referralId={null} />
                </>
              ) : (
                <p className="mt-2 rounded-2xl bg-surface-muted p-4 text-sm text-ink-muted">{t.caseAdmin.survivorThread.notLinked}</p>
              )}
            </section>
          </>
        ) : (
        <section>
          <h2 className="text-lg font-semibold text-ink">{p.planTitle}</h2>
          {!c.fullAccess && <p className="text-sm text-ink-muted">{p.planLimited}</p>}
          <ul className="mt-2 space-y-3">
            {c.plan.map((r) => {
              const canAct = (c.fullAccess || r.mine) && !c.closed;
              const types = r.need ? NEED_SERVICE_TYPES[r.need as keyof typeof NEED_SERVICE_TYPES] ?? [] : [];
              const forwardTo = services.filter((s) => types.includes(s.category) && s.id !== r.service?.id).map((s) => ({ id: s.id, name: s.name }));
              return (
                <li key={r.id} className={cn('rounded-3xl border bg-surface p-4', r.escalated ? 'border-peach' : 'border-line', FINISHED.includes(r.status) && 'opacity-60')}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">{needLabel(r.need)}</p>
                      <p className="text-sm text-ink-muted">{r.service?.name ?? p.noService}</p>
                      {r.dueAt && !FINISHED.includes(r.status) && <p className="text-xs text-ink-muted">{p.due.replace('{time}', when(r.dueAt))}</p>}
                    </div>
                    <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold', r.priority === 'critical' && !FINISHED.includes(r.status) ? 'bg-sos-soft text-sos' : statusBadge(r.status))}>
                      {statusLabel(r.status)}
                    </span>
                  </div>
                  {canAct && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <ReferralButtons referralId={r.id} status={r.status} t={p} />
                      {!FINISHED.includes(r.status) && r.status !== 'suggested' && <ForwardReferral referralId={r.id} options={forwardTo} t={p} />}
                    </div>
                  )}
                  {r.service?.phone && c.fullAccess && !r.mine && (
                    <a href={telUrl(r.service.phone)} className="mt-2 inline-flex items-center gap-1 text-sm text-brand hover:underline">
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      {r.service.phone}
                    </a>
                  )}
                  {/* Organisation staff: their thread with the case admin about this referral. */}
                  {r.mine && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-sm font-medium text-brand">{t.caseAdmin.orgThread.withCaseWorker}</summary>
                      <div className="mt-2">
                        <Thread reportId={c.id} referralId={r.id} />
                      </div>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>

          {!c.closed && (
            <div className="mt-4 rounded-3xl bg-surface-muted p-4">
              <h3 className="font-semibold text-ink">{p.suggestTitle}</h3>
              <p className="mb-3 text-xs text-ink-muted">{p.suggestHint}</p>
              <SuggestNeed code={c.code} options={suggestOptions} t={p} />
            </div>
          )}
        </section>
        )}
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        {hasOrg && (
          <section>
            <h2 className="text-lg font-semibold text-ink">{p.notesTitle}</h2>
            <p className="mb-3 text-xs text-ink-muted">{p.notesHint}</p>
            <NoteForm code={c.code} t={p} />
            <ul className="mt-4 space-y-2">
              {c.notes.map((n) => (
                <li key={n.id} className="rounded-2xl border border-line bg-surface p-3">
                  <p className="whitespace-pre-wrap text-sm text-ink">{n.body}</p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {n.author ?? '—'} · {when(n.at)}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h2 className="text-lg font-semibold text-ink">{p.timeline}</h2>
          <ol className="mt-3 space-y-3 border-l-2 border-line pl-5">
            {c.events.map((e) => (
              <li key={e.id} className="relative">
                <span className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-surface bg-brand" aria-hidden="true" />
                <p className="text-sm text-ink">{eventText(e.type, e.data)}</p>
                <p className="text-xs text-ink-muted">
                  {when(e.at)} · {e.actor}
                </p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
