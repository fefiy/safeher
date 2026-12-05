import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Users } from 'lucide-react';
import { getT } from '@/lib/i18n/server';
import { getOrganisation, listOrgServices } from '../../data';
import { OrgStatusBadge } from '../../ui';
import { OrgDetailForm, OrgStatusButtons } from './org-detail';

export const dynamic = 'force-dynamic';

export default async function OrganisationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ t, locale }, org] = await Promise.all([getT(), getOrganisation(id)]);
  if (!org) notFound();
  const services = await listOrgServices(org.id);
  const a = t.admin;
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale === 'en' ? 'en-GB' : locale);

  return (
    <div className="space-y-6">
      <Link href="/admin/orgs" className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {a.orgs.back}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{org.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-muted">
            <OrgStatusBadge status={org.status} t={a} />
            {org.status === 'verified' && org.verifiedAt && <span>{a.org.verified.replace('{date}', date(org.verifiedAt))}</span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <OrgStatusButtons id={org.id} status={org.status} t={a} />
          <Link
            href={`/admin/orgs/${org.id}/staff`}
            className="inline-flex h-10 items-center gap-2 rounded-2xl border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-muted"
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            {a.org.manageStaff}
          </Link>
        </div>
      </div>

      <section className="rounded-3xl border border-line bg-surface p-5">
        <h2 className="mb-4 text-lg font-semibold text-ink">{a.org.details}</h2>
        <OrgDetailForm org={org} t={a} />
      </section>

      <section className="rounded-3xl border border-line bg-surface p-5">
        <h2 className="text-lg font-semibold text-ink">{a.org.services}</h2>
        {services.length === 0 ? (
          <p className="mt-2 text-sm text-ink-muted">{a.org.noServices}</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {services.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span className="text-ink">{s.name}</span>
                <span className="flex items-center gap-2 text-xs text-ink-muted">
                  <span>{s.category}</span>
                  <span className="rounded-full bg-surface-muted px-2 py-0.5">
                    {s.reviewStatus === 'proposed' ? a.review.title : s.reviewStatus === 'rejected' ? a.review.rejected : a.review.approved}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
