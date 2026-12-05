// Case admin's middle column: each need → organisation → consent → send, with the
// organisation thread under each sent referral, and onward requests from organisations.
import { AlertTriangle, MessageSquare } from 'lucide-react';
import { statusBadge } from '@/components/cases/badges';
import { Thread } from '@/components/cases/thread';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import type { ReferralOption, StaffCase } from '@/lib/portal';
import { NEED_OPTIONS, type NeedOption } from '@/lib/referral';
import { cn } from '@/lib/utils';
import { AcknowledgeOnward, DeclineOnward, SendNeed, SuggestNeed } from './staff-controls';

const FINISHED = ['closed', 'declined', 'completed'];
const RESENDABLE = ['suggested', 'sent', 'declined', 'not_reached'];

export function CaseAdminPlan({
  c,
  t,
  options,
  when,
}: {
  c: StaffCase;
  t: Dictionary;
  options: Record<NeedOption, ReferralOption[]>;
  when: (iso: string) => string;
}) {
  const p = t.caseAdmin.plan;
  const ct = t.portal.case;
  const needLabel = (n: string | null) => (n ? (t.referral.needs.options as Record<string, { label: string }>)[n]?.label ?? n : '—');
  const statusLabel = (s: string) => (t.referral.result.status as Record<string, string>)[s] ?? s;
  const fieldLabel = (f: string) => (t.referral.consent.fields as Record<string, string>)[f] ?? f;

  // Urgent onward referrals already sent by an organisation, not yet acknowledged.
  const urgent = c.plan.filter((r) => r.addedBy === 'provider' && r.urgent && !r.acknowledged);
  const active = new Set(c.plan.filter((x) => !FINISHED.includes(x.status)).map((x) => x.need));
  const addOptions = NEED_OPTIONS.filter((n) => !active.has(n)).map((n) => ({ need: n as NeedOption, label: needLabel(n) }));
  // Newest first within each need is enough; finished ones go last.
  const plan = [...c.plan].sort((a, b) => Number(FINISHED.includes(a.status)) - Number(FINISHED.includes(b.status)));

  return (
    <section>
      <h2 className="text-lg font-semibold text-ink">{p.title}</h2>

      {urgent.map((r) => (
        <div key={`u-${r.id}`} role="alert" className="mt-3 rounded-3xl border-2 border-sos bg-sos-soft p-4">
          <p className="flex items-center gap-1.5 font-semibold text-sos">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            {p.urgentBanner.replace('{org}', r.requestedBy ?? t.caseAdmin.thread.organisation)}
          </p>
          <p className="mt-1 text-sm text-ink">
            {needLabel(r.need)} → {r.service?.name ?? ct.noService} · {statusLabel(r.status)}
          </p>
          {r.note && <p className="mt-1 whitespace-pre-wrap text-sm italic text-ink">“{r.note}”</p>}
          <div className="mt-3">
            <AcknowledgeOnward code={c.code} referralId={r.id} t={t.caseAdmin} />
          </div>
        </div>
      ))}

      <ul className="mt-3 space-y-3">
        {plan.map((r) => {
          const need = r.need as NeedOption | null;
          const consent = need ? c.consents[need] : undefined;
          // Withdrawn consent is saved as a row with no fields: that is no consent.
          const consented = !!consent && consent.length > 0;
          const finished = FINISHED.includes(r.status) && r.status !== 'declined';
          const onwardRequest = r.addedBy === 'provider' && r.status === 'suggested';
          const canSend = !!need && !c.closed && RESENDABLE.includes(r.status);
          const sendLabel = onwardRequest ? p.approveSend : r.status === 'sent' || r.status === 'declined' || r.status === 'not_reached' ? p.resend : p.send;
          return (
            <li key={r.id} className={cn('rounded-3xl border bg-surface p-4', onwardRequest ? 'border-peach' : 'border-line', finished && 'opacity-60')}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{needLabel(r.need)}</p>
                  <p className="text-sm text-ink-muted">
                    {r.service?.name ?? ct.noService}
                    {r.orgName && r.orgName !== r.service?.name ? ` — ${r.orgName}` : ''}
                  </p>
                  {r.dueAt && !FINISHED.includes(r.status) && r.status !== 'suggested' && (
                    <p className="text-xs text-ink-muted">{ct.due.replace('{time}', when(r.dueAt))}</p>
                  )}
                </div>
                <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold', statusBadge(r.status))}>{statusLabel(r.status)}</span>
              </div>

              {onwardRequest && (
                <p className="mt-2 rounded-2xl bg-peach-soft px-3 py-2 text-sm text-ink">
                  {p.onwardRequest.replace('{org}', r.requestedBy ?? t.caseAdmin.thread.organisation)}
                  {r.note && <span className="mt-1 block whitespace-pre-wrap italic">“{r.note}”</span>}
                </p>
              )}

              {need && !finished && (
                <p className="mt-2 text-xs text-ink-muted">
                  {consented ? p.consentShared.replace('{fields}', consent.map(fieldLabel).join(', ')) : p.consentMissing}
                </p>
              )}

              {canSend && need && (
                <div className="mt-3">
                  <SendNeed
                    code={c.code}
                    need={need}
                    referralId={r.id}
                    currentServiceId={r.service?.id ?? null}
                    options={options[need] ?? []}
                    consented={consented}
                    canAsk={c.linked}
                    sendLabel={sendLabel}
                    t={t.caseAdmin}
                  />
                  {onwardRequest && (
                    <div className="mt-2">
                      <DeclineOnward code={c.code} referralId={r.id} t={t.caseAdmin} />
                    </div>
                  )}
                </div>
              )}

              {r.service && r.status !== 'suggested' && (
                <details className="group mt-3">
                  <summary className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-brand">
                    <MessageSquare className="h-4 w-4" aria-hidden="true" />
                    {t.caseAdmin.orgThread.show.replace('{org}', r.orgName ?? r.service.name)}
                  </summary>
                  <p className="mb-2 mt-1 text-xs text-ink-muted">{t.caseAdmin.orgThread.hint}</p>
                  <Thread reportId={c.id} referralId={r.id} />
                </details>
              )}
            </li>
          );
        })}
      </ul>

      {!c.closed && addOptions.length > 0 && (
        <div className="mt-4 rounded-3xl bg-surface-muted p-4">
          <h3 className="font-semibold text-ink">{p.addNeed}</h3>
          <p className="mb-3 text-xs text-ink-muted">{ct.suggestHint}</p>
          <SuggestNeed code={c.code} options={addOptions} t={ct} />
        </div>
      )}
    </section>
  );
}
