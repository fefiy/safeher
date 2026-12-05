import Link from 'next/link';
import { Select } from '@/components/ui/field';
import { getT } from '@/lib/i18n/server';
import { NEEDS } from '@/lib/types';
import { listOrganisations } from '../data';
import { NeedBadges, OrgStatusBadge } from '../ui';
import { AddOrganisation } from './add-organisation';

export const dynamic = 'force-dynamic';
const PAGE = 50;

export default async function OrganisationsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; need?: string; q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const [{ t }, orgs] = await Promise.all([getT(), listOrganisations(sp)]);
  const a = t.admin;
  const o = a.orgs;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
  const shown = orgs.slice(0, page * PAGE);
  const more = new URLSearchParams({ ...(sp.status && { status: sp.status }), ...(sp.need && { need: sp.need }), ...(sp.q && { q: sp.q }), page: String(page + 1) });

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{o.title}</h1>
          <p className="mt-1 text-sm text-ink-muted">{o.lead}</p>
        </div>
        <AddOrganisation t={a} />
      </div>

      <form className="mt-6 grid gap-3 rounded-3xl border border-line bg-surface p-4 sm:grid-cols-[1fr_auto_auto_auto]" role="search">
        <label className="sr-only" htmlFor="q">{o.search}</label>
        <input
          id="q"
          name="q"
          defaultValue={sp.q ?? ''}
          placeholder={o.search}
          className="h-11 rounded-2xl border border-line bg-surface px-4 text-sm text-ink"
        />
        <Select name="status" defaultValue={sp.status ?? ''} aria-label={o.status} className="h-11 text-sm">
          <option value="">{o.allStatuses}</option>
          {(['pending', 'verified', 'suspended'] as const).map((s) => (
            <option key={s} value={s}>{a.status[s]}</option>
          ))}
        </Select>
        <Select name="need" defaultValue={sp.need ?? ''} aria-label={o.needs} className="h-11 text-sm">
          <option value="">{o.allNeeds}</option>
          {NEEDS.map((n) => (
            <option key={n} value={n}>{a.needs[n]}</option>
          ))}
        </Select>
        <button type="submit" className="h-11 rounded-2xl bg-brand px-5 text-sm font-semibold text-brand-fg">
          {o.filter}
        </button>
      </form>

      <p className="mt-4 text-xs text-ink-muted">
        {o.showing.replace('{n}', String(shown.length)).replace('{total}', String(orgs.length))}
      </p>
      <div className="mt-2 overflow-x-auto rounded-3xl border border-line bg-surface">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-left text-xs text-ink-muted">
            <tr>
              <th className="px-4 py-3 font-medium">{o.name}</th>
              <th className="px-4 py-3 font-medium">{o.type}</th>
              <th className="px-4 py-3 font-medium">{o.needs}</th>
              <th className="px-4 py-3 font-medium">{o.status}</th>
              <th className="px-4 py-3 text-right font-medium">{o.staff}</th>
              <th className="px-4 py-3 text-right font-medium">{o.services}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((x) => (
              <tr key={x.id} className="hover:bg-surface-muted">
                <td className="px-4 py-3">
                  <Link href={`/admin/orgs/${x.id}`} className="font-medium text-ink hover:text-brand">
                    {x.name}
                  </Link>
                  <span className="block text-xs text-ink-muted">{x.region}</span>
                </td>
                <td className="px-4 py-3 text-ink-muted">{x.type ?? '—'}</td>
                <td className="px-4 py-3"><NeedBadges needs={x.needs} t={a} /></td>
                <td className="px-4 py-3"><OrgStatusBadge status={x.status} t={a} /></td>
                <td className="px-4 py-3 text-right tabular-nums">{x.staffCount}</td>
                <td className="px-4 py-3 text-right tabular-nums">{x.serviceCount}</td>
              </tr>
            ))}
            {orgs.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-ink-muted">{o.none}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {shown.length < orgs.length && (
        <div className="mt-4 text-center">
          <Link href={`/admin/orgs?${more}`} className="text-sm font-medium text-brand" scroll={false}>
            +{Math.min(PAGE, orgs.length - shown.length)}
          </Link>
        </div>
      )}
    </div>
  );
}
