import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { FormNotice } from '@/components/ui/field';
import { getT } from '@/lib/i18n/server';
import type { ServiceType } from '@/lib/types';
import { getOrganisation, listOrgStaff } from '../../../data';
import { OrgStatusBadge } from '../../../ui';
import { AddStaff, RemoveStaff } from './staff-forms';

export const dynamic = 'force-dynamic';

export default async function OrgStaffPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ t }, org] = await Promise.all([getT(), getOrganisation(id)]);
  if (!org) notFound();
  const staff = await listOrgStaff(org.id);
  const a = t.admin;
  const s = a.staff;
  // Pre-fill the service type from the organisation's first need.
  const defaultType: ServiceType = (org.needs[0] as ServiceType | undefined) ?? 'health';

  return (
    <div className="space-y-6">
      <Link href={`/admin/orgs/${org.id}`} className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {org.name}
      </Link>
      <div>
        <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight text-ink">
          {s.title.replace('{org}', org.name)}
          <OrgStatusBadge status={org.status} t={a} />
        </h1>
        <p className="mt-1 text-sm text-ink-muted">{s.lead}</p>
      </div>

      <section className="rounded-3xl border border-line bg-surface p-5">
        <h2 className="mb-4 text-lg font-semibold text-ink">{s.add}</h2>
        {org.status === 'verified' ? (
          <AddStaff orgId={org.id} defaultType={defaultType} t={a} />
        ) : (
          <FormNotice>{s.notVerified}</FormNotice>
        )}
      </section>

      <section className="overflow-x-auto rounded-3xl border border-line bg-surface">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="text-left text-xs text-ink-muted">
            <tr>
              <th className="px-4 py-3 font-medium">{s.fullName}</th>
              <th className="px-4 py-3 font-medium">{s.email}</th>
              <th className="px-4 py-3 font-medium">{s.serviceType}</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {staff.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3 text-ink">{p.fullName || '—'}</td>
                <td className="px-4 py-3 text-ink-muted">{p.email ?? '—'}</td>
                <td className="px-4 py-3 text-ink-muted">{p.serviceType ?? '—'}</td>
                <td className="px-4 py-3 text-right">
                  <RemoveStaff orgId={org.id} userId={p.id} t={a} />
                </td>
              </tr>
            ))}
            {staff.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-ink-muted">{s.none}</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
