import Link from 'next/link';
import { BarChart3, Building2, ClipboardCheck, UserPlus } from 'lucide-react';
import { getSession } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { adminCounts, adminDashboardLists } from './data';
import { NeedBadges, OrgStatusBadge } from './ui';

export const dynamic = 'force-dynamic';

/** Admin dashboard: organisations, verification and the review queue. No case data. */
export default async function AdminOverview() {
  // The layout has already checked the role.
  const [{ t, locale }, c, lists, session] = await Promise.all([getT(), adminCounts(), adminDashboardLists(), getSession()]);
  const a = t.admin;
  const o = a.overview;
  const isSysadmin = session?.profile?.role === 'sysadmin';
  const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(locale === 'en' ? 'en-GB' : locale) : '');

  const tiles = [
    { label: o.pendingOrgs, value: c.pendingOrgs, href: '/admin/orgs?status=pending', alert: c.pendingOrgs > 0 },
    { label: o.verifiedOrgs, value: c.verifiedOrgs, href: '/admin/orgs?status=verified', alert: false },
    { label: o.proposedServices, value: c.proposedServices, href: '/admin/services', alert: c.proposedServices > 0 },
    { label: o.suspendedOrgs, value: c.suspendedOrgs, href: '/admin/orgs?status=suspended', alert: false },
    { label: o.orgStaff, value: c.orgStaff, href: '/admin/orgs', alert: false },
  ];
  const tasks = [
    { href: '/admin/orgs', label: o.taskAddOrg, Icon: Building2 },
    { href: '/admin/orgs?status=verified', label: o.taskStaff, Icon: UserPlus },
    { href: '/admin/services', label: o.taskReview, Icon: ClipboardCheck },
    ...(isSysadmin ? [{ href: '/admin/stats', label: o.taskStats, Icon: BarChart3 }] : []),
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{a.title}</h1>
        <p className="mt-1 text-sm text-ink-muted">{a.lead}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {tiles.map((x) => (
          <Link key={x.label} href={x.href} className="rounded-3xl border border-line bg-surface p-4 transition-colors hover:bg-surface-muted">
            <p className="text-xs text-ink-muted">{x.label}</p>
            <p className={`mt-1 text-3xl font-semibold tabular-nums ${x.alert ? 'text-brand' : 'text-ink'}`}>{x.value}</p>
          </Link>
        ))}
      </div>

      <section>
        <h2 className="text-lg font-semibold text-ink">{o.tasks}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {tasks.map(({ href, label, Icon }) => (
            <Link key={label} href={href} className="flex items-center gap-3 rounded-3xl border border-line bg-surface p-4 text-sm font-medium text-ink hover:bg-surface-muted">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              {label}
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={o.pendingList} href="/admin/orgs?status=pending" more={o.viewAll} empty={o.pendingEmpty} count={lists.pending.length}>
          {lists.pending.map((org) => (
            <li key={org.id}>
              <Link href={`/admin/orgs/${org.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-muted">
                <span>
                  <span className="block font-medium text-ink">{org.name}</span>
                  <span className="block text-xs text-ink-muted">{org.region} · {date(org.createdAt)}</span>
                </span>
                <OrgStatusBadge status={org.status} t={a} />
              </Link>
            </li>
          ))}
        </Panel>

        <Panel title={o.verifiedList} href="/admin/orgs?status=verified" more={o.viewAll} empty={o.verifiedEmpty} count={lists.verified.length}>
          {lists.verified.map((org) => (
            <li key={org.id}>
              <Link href={`/admin/orgs/${org.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-muted">
                <span className="min-w-0">
                  <span className="block truncate font-medium text-ink">{org.name}</span>
                  <span className="mt-1 block"><NeedBadges needs={org.needs} t={a} /></span>
                </span>
                <span className="shrink-0 text-xs text-ink-muted">{date(org.verifiedAt)}</span>
              </Link>
            </li>
          ))}
        </Panel>

        <Panel title={o.reviewList} href="/admin/services" more={o.viewAll} empty={o.reviewEmpty} count={lists.proposed.length}>
          {lists.proposed.map((s) => (
            <li key={s.id}>
              <Link href="/admin/services" className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-muted">
                <span>
                  <span className="block font-medium text-ink">{s.name}</span>
                  <span className="block text-xs text-ink-muted">{s.orgName ?? '—'}</span>
                </span>
                <span className="text-xs text-ink-muted">{s.category}</span>
              </Link>
            </li>
          ))}
        </Panel>
      </div>
    </div>
  );
}

function Panel({
  title,
  href,
  more,
  empty,
  count,
  children,
}: {
  title: string;
  href: string;
  more: string;
  empty: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-3xl border border-line bg-surface">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="font-semibold text-ink">{title}</h2>
        <Link href={href} className="text-xs font-medium text-brand">{more} →</Link>
      </div>
      {count === 0 ? <p className="px-4 py-6 text-sm text-ink-muted">{empty}</p> : <ul className="divide-y divide-line text-sm">{children}</ul>}
    </section>
  );
}
