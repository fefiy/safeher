import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Baby, Eye, ShieldAlert } from 'lucide-react';
import { PRIORITY_BADGE, statusBadge } from '@/components/cases/badges';
import { Countdown } from '@/components/cases/countdown';
import { RealtimeRefresh } from '@/components/cases/realtime-refresh';
import { Thread } from '@/components/cases/thread';
import { getT } from '@/lib/i18n/server';
import { getOrgReferral, getOrgStaff, onwardOptions } from '@/lib/org';
import { NEED_OPTIONS } from '@/lib/referral';
import { cn } from '@/lib/utils';
import { OnwardForm, StatusButtons } from './controls';

export const metadata = { title: 'Referral' };
export const dynamic = 'force-dynamic';

const DONE = ['completed', 'declined', 'closed'];

function stillOpen(deadline: string | null) {
  return deadline && new Date(deadline).getTime() > Date.now() ? deadline : null;
}

export default async function OrgReferralPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await getOrgStaff();
  if (!staff) redirect(`/login?next=/org/referrals/${id}`);
  // Ownership is checked before anything is read; another organisation's referral is a 404.
  const view = await getOrgReferral(staff, id);
  if (!view) notFound();
  const { referral: r, case: c, entry } = view;

  const [{ t, locale }, options] = await Promise.all([getT(), onwardOptions(r.serviceId)]);
  const o = t.org;
  const p = t.portal.case;
  const needLabel = (n: string | null) => (n ? (t.referral.needs.options as Record<string, { label: string }>)[n]?.label ?? n : '—');
  const statusLabel = (s: string) => (t.referral.result.status as Record<string, string>)[s] ?? s;
  const when = (iso: string) =>
    new Date(iso).toLocaleString(locale === 'en' ? 'en-GB' : locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const shared = (f: string) => c.fields.includes(f as never);
  const done = DONE.includes(r.status);
  const deadline = !done && r.need === 'health' ? stillOpen(c.healthDeadline) : null;

  const field = (label: string, key: string, value: React.ReactNode) => (
    <div key={key} className="py-3">
      <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</dt>
      <dd className="mt-0.5 text-ink">{shared(key) ? value : <span className="text-sm italic text-ink-muted">{p.notShared}</span>}</dd>
    </div>
  );

  const needs = NEED_OPTIONS.map((n) => ({
    need: n,
    label: needLabel(n),
    services: options[n].map((s) => ({ id: s.id, label: s.orgName && s.orgName !== s.name ? `${s.name} · ${s.orgName}` : s.name, open24h: s.open24h })),
  }));

  return (
    <div>
      <RealtimeRefresh reportId={c.id} />
      <Link href="/org" className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {o.referral.back}
      </Link>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <h1 className="font-mono text-2xl font-semibold tracking-wider text-ink">{c.code}</h1>
        <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', PRIORITY_BADGE[r.priority])}>{t.myCases.priority[r.priority]}</span>
        <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', statusBadge(r.status))}>{statusLabel(r.status)}</span>
      </div>
      <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-muted">
        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
        {o.referral.viewLogged}
      </p>

      {r.urgent && !done && (
        <p className="mt-4 flex items-center gap-2 rounded-3xl bg-sos px-4 py-3 font-semibold text-brand-fg">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          {o.referral.urgentBanner}
        </p>
      )}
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
        <div className="mt-4 max-w-md rounded-3xl bg-sos-soft p-4">
          <p className="flex items-center gap-1.5 font-semibold text-sos">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            {t.portal.inbox.health72}
          </p>
          <div className="mt-2">
            <Countdown deadline={deadline} template={t.referral.result.hours} label={t.referral.result.timeLeft} />
          </div>
        </div>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <div className="space-y-8">
          <section>
            <h2 className="text-lg font-semibold text-ink">{o.referral.details}</h2>
            <dl className="mt-2 divide-y divide-line rounded-3xl border border-line bg-surface px-5">
              <div className="py-3">
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">{o.referral.need}</dt>
                <dd className="mt-0.5 text-ink">{needLabel(r.need)}</dd>
              </div>
              {entry?.service && (
                <div className="py-3">
                  <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">{o.referral.service}</dt>
                  <dd className="mt-0.5 text-ink">
                    {entry.service.name}
                    {entry.dueAt && !done && <span className="block text-sm text-ink-muted">{p.due.replace('{time}', when(entry.dueAt))}</span>}
                  </dd>
                </div>
              )}
              {c.fields.length === 0 ? (
                <p className="py-3 text-sm text-ink-muted">{o.referral.noConsentYet}</p>
              ) : (
                <>
                  {field(p.name, 'name', c.fullName || '—')}
                  {field(
                    p.what,
                    'what_happened',
                    (c.abuseTypes ?? []).map((a) => (t.referral.what.options as Record<string, { label: string }>)[a]?.label ?? a).join(', ') || '—',
                  )}
                  {field(p.when, 'when', c.occurredUnknown ? p.unknownTime : c.occurredAt ? `≈ ${when(c.occurredAt)}` : '—')}
                  {field(p.injured, 'injuries', c.injured ? (t.referral.injured.options as Record<string, string>)[c.injured] ?? c.injured : '—')}
                  {field(p.story, 'description', <span className="whitespace-pre-wrap">{c.description || '—'}</span>)}
                </>
              )}
            </dl>
          </section>

          {!done && (
            <section>
              <h2 className="text-lg font-semibold text-ink">{o.referral.actionsTitle}</h2>
              <div className="mt-3">
                <StatusButtons referralId={r.id} status={r.status} t={o} />
              </div>
            </section>
          )}

          {!done && (
            <section className="rounded-3xl bg-surface-muted p-5">
              <h2 className="text-lg font-semibold text-ink">{o.onward.title}</h2>
              <p className="mb-4 text-sm text-ink-muted">{o.onward.lead}</p>
              <OnwardForm referralId={r.id} needs={needs} t={o} />
            </section>
          )}
        </div>

        <section>
          <h2 className="text-lg font-semibold text-ink">{o.referral.threadTitle}</h2>
          <p className="mb-3 text-xs text-ink-muted">{o.referral.threadHint}</p>
          <Thread reportId={c.id} referralId={r.id} />
        </section>
      </div>
    </div>
  );
}
