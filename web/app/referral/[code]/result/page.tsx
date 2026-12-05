import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CheckCircle2, Navigation, Phone } from 'lucide-react';
import { getSession } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { NEED_OPTIONS, type NeedOption } from '@/lib/referral';
import { directionsUrl, telUrl } from '@/lib/service-links';
import { getServices } from '@/lib/services';
import { createAdminClient } from '@/lib/supabase/server';
import { cn } from '@/lib/utils';
import { Countdown } from '@/components/cases/countdown';

// The case code is a reference number, not a secret: the page only shows a case that
// belongs to the logged-in survivor.
export const metadata = { title: 'Request sent' };
export const dynamic = 'force-dynamic';

/** The deadline, if it has not passed yet. */
function stillOpen(deadline: string | null): string | null {
  return deadline && new Date(deadline).getTime() > Date.now() ? deadline : null;
}

type RefRow = { id: string; need: NeedOption | null; status: string; priority: string; service_id: string | null };

export default async function ReferralResultPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ voice?: string }>;
}) {
  const [{ code }, { voice }] = await Promise.all([params, searchParams]);
  const session = await getSession();
  if (!session) notFound();
  const [{ t }, services] = await Promise.all([getT(), getServices()]);
  const r = t.referral.result;
  const db = createAdminClient();

  const { data: report } = await db
    .from('reports')
    .select('id, case_code, priority, health_deadline')
    .eq('case_code', decodeURIComponent(code).slice(0, 40))
    .eq('survivor_id', session.userId)
    .maybeSingle<{ id: string; case_code: string; priority: string; health_deadline: string | null }>();
  if (!report) notFound();

  const { data: refs } = await db
    .from('referrals')
    .select('id, need, status, priority, service_id')
    .eq('report_id', report.id)
    .returns<RefRow[]>();

  const plan = (refs ?? []).sort(
    (a, b) => NEED_OPTIONS.indexOf(a.need ?? 'health') - NEED_OPTIONS.indexOf(b.need ?? 'health'),
  );
  const byId = new Map(services.map((s) => [s.id, s]));
  const critical = report.priority === 'critical';
  const healthDeadline = stillOpen(report.health_deadline);
  const nearest24h =
    services.find((s) => s.category === 'one_stop' && s.open24h) ?? services.find((s) => s.category === 'health' && s.open24h) ?? null;

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <CheckCircle2 className="h-10 w-10 text-mint" aria-hidden="true" />
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-ink">{r.title}</h1>

      {voice === 'failed' && (
        <p role="status" className="mt-4 rounded-2xl bg-peach-soft px-4 py-3 text-sm text-ink">
          {r.voiceFailed}
        </p>
      )}

      <div className="mt-6 rounded-3xl border border-line bg-surface p-5">
        <p className="text-sm text-ink-muted">{r.code}</p>
        <p className="mt-1 font-mono text-2xl font-semibold tracking-wider text-ink">{report.case_code}</p>
        <p className="mt-2 text-sm text-ink-muted">{r.codeHint}</p>
      </div>

      {critical && healthDeadline && (
        <section className="mt-6 rounded-3xl bg-sos-soft p-5" aria-labelledby="urgent-title">
          <h2 id="urgent-title" className="text-lg font-semibold text-sos">{r.criticalTitle}</h2>
          <p className="mt-1 text-sm text-ink">{r.criticalBody}</p>
          <div className="mt-4">
            <Countdown deadline={healthDeadline} template={r.hours} label={r.timeLeft} />
          </div>
          {nearest24h && (
            <div className="mt-4 rounded-2xl bg-surface p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-peach">{r.nearest}</p>
              <p className="mt-1 font-semibold text-ink">{nearest24h.name}</p>
              {nearest24h.address && <p className="text-sm text-ink-muted">{nearest24h.address}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {nearest24h.phone && (
                  <a href={telUrl(nearest24h.phone)} className="inline-flex h-11 items-center gap-2 rounded-2xl bg-brand px-4 font-semibold text-brand-fg">
                    <Phone className="h-4 w-4" aria-hidden="true" />
                    {t.services.call}
                  </a>
                )}
                <a
                  href={directionsUrl(nearest24h)}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex h-11 items-center gap-2 rounded-2xl border border-line bg-surface px-4 font-semibold text-ink"
                >
                  <Navigation className="h-4 w-4" aria-hidden="true" />
                  {t.services.directions}
                </a>
              </div>
            </div>
          )}
        </section>
      )}

      <section className="mt-8">
        <h2 className="text-xl font-semibold text-ink">{r.planTitle}</h2>
        <p className="mt-1 text-sm text-ink-muted">{r.planLead}</p>
        <ul className="mt-4 space-y-3">
          {plan.map((ref) => {
            const s = ref.service_id ? byId.get(ref.service_id) : null;
            const needLabel = ref.need ? t.referral.needs.options[ref.need as keyof typeof t.referral.needs.options]?.label : null;
            const status = r.status[ref.status as keyof typeof r.status] ?? ref.status;
            return (
              <li key={ref.id} className="flex items-start justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{needLabel ?? '—'}</p>
                  <p className="text-sm text-ink-muted">{s?.name ?? r.waitingService}</p>
                </div>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold',
                    ref.priority === 'critical' ? 'bg-sos-soft text-sos' : 'bg-mint-soft text-mint',
                  )}
                >
                  {status}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="mt-10 flex flex-col gap-3 sm:flex-row">
        <Link href="/my-cases" className="inline-flex h-12 items-center justify-center rounded-2xl bg-brand px-6 font-semibold text-brand-fg hover:opacity-90">
          {r.myCases}
        </Link>
        <Link href="/" className="inline-flex h-12 items-center justify-center rounded-2xl border border-line bg-surface px-6 font-semibold text-ink hover:bg-surface-muted">
          {r.home}
        </Link>
      </div>
    </div>
  );
}
