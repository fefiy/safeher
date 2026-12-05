import { redirect } from 'next/navigation';
import { Clock, MapPin, Phone } from 'lucide-react';
import { getT } from '@/lib/i18n/server';
import { getOrgStaff, listOrgServices } from '@/lib/org';
import { NEED_SERVICE_TYPES } from '@/lib/referral';
import { cn } from '@/lib/utils';
import { ServiceForm } from './service-form';

export const metadata = { title: 'Our services' };
export const dynamic = 'force-dynamic';

const BADGE = {
  proposed: 'bg-peach-soft text-peach',
  approved: 'bg-mint-soft text-mint',
  rejected: 'bg-sos-soft text-sos',
} as const;

export default async function OrgServicesPage() {
  const staff = await getOrgStaff();
  if (!staff) redirect('/login?next=/org/services');
  const [{ t }, services] = await Promise.all([getT(), listOrgServices(staff)]);
  const s = t.org.services;
  const categories = [...new Set(Object.values(NEED_SERVICE_TYPES).flat())].map((c) => ({ value: c, label: s.categories[c] ?? c }));

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-ink">{s.title}</h1>
      <p className="mt-1 max-w-3xl text-sm text-ink-muted">{s.lead}</p>

      {services.length === 0 ? (
        <p className="mt-6 rounded-3xl border border-line bg-surface p-8 text-center text-ink-muted">{s.empty}</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {services.map((x) => {
            const listed = x.active && x.reviewStatus === 'approved';
            return (
              <li key={x.id} className="rounded-3xl border border-line bg-surface p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold text-ink">{x.name}</h2>
                    <p className="text-sm text-ink-muted">{s.categories[x.category] ?? x.category}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', BADGE[x.reviewStatus])}>{s.status[x.reviewStatus]}</span>
                    {!listed && <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs text-ink-muted">{s.hidden}</span>}
                  </div>
                </div>
                {x.reviewStatus === 'rejected' && x.reviewNote && (
                  <p className="mt-3 rounded-2xl bg-sos-soft px-3 py-2 text-sm text-ink">{s.reviewNote.replace('{note}', x.reviewNote)}</p>
                )}
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {x.address || '—'}
                  </span>
                  {x.phone && (
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      {x.phone}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {x.open24h ? s.form.open24h : x.hours || '—'}
                  </span>
                </div>
                {x.description && <p className="mt-2 text-sm text-ink">{x.description}</p>}
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-medium text-brand">{s.edit}</summary>
                  <p className="mt-2 text-xs text-ink-muted">{s.editHint}</p>
                  <div className="mt-3">
                    <ServiceForm t={s} categories={categories} service={x} />
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}

      <section className="mt-8 rounded-3xl bg-surface-muted p-5">
        <h2 className="text-lg font-semibold text-ink">{s.propose}</h2>
        <div className="mt-4">
          <ServiceForm t={s} categories={categories} service={null} />
        </div>
      </section>
    </div>
  );
}
