import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AlertTriangle, MessageSquare } from 'lucide-react';
import { PRIORITY_BADGE, statusBadge } from '@/components/cases/badges';
import { getT } from '@/lib/i18n/server';
import { getOrgStaff, listOrgReferrals, orgReferralForCase, tabOf, type OrgTab } from '@/lib/org';
import { cn } from '@/lib/utils';
import { OrgLive } from './org-live';

export const metadata = { title: 'Referrals' };
export const dynamic = 'force-dynamic';

const TABS: OrgTab[] = ['new', 'active', 'done'];

export default async function OrgInboxPage({ searchParams }: { searchParams: Promise<{ tab?: string; case?: string }> }) {
  const { tab: rawTab, case: caseCode } = await searchParams;
  const staff = await getOrgStaff();
  if (!staff) redirect('/login?next=/org');

  // Links that carry only a case code (notifications): open this organisation's referral for it.
  if (caseCode) {
    const id = await orgReferralForCase(staff, caseCode);
    redirect(id ? `/org/referrals/${id}` : '/org');
  }

  const [{ t, locale }, items] = await Promise.all([getT(), listOrgReferrals(staff)]);
  const o = t.org;
  const tab: OrgTab = TABS.includes(rawTab as OrgTab) ? (rawTab as OrgTab) : 'new';
  const shown = items.filter((i) => tabOf(i.status) === tab);
  const count = (k: OrgTab) => items.filter((i) => tabOf(i.status) === k).length;
  const when = (iso: string) =>
    new Date(iso).toLocaleString(locale === 'en' ? 'en-GB' : locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const needLabel = (n: string | null) => (n ? (t.referral.needs.options as Record<string, { label: string }>)[n]?.label ?? n : '—');
  const statusLabel = (s: string) => (t.referral.result.status as Record<string, string>)[s] ?? s;

  return (
    <div>
      <OrgLive userId={staff.userId} />
      <h1 className="text-2xl font-semibold tracking-tight text-ink">{o.inbox.title}</h1>
      <p className="mt-1 text-sm text-ink-muted">{o.inbox.lead}</p>

      <div role="tablist" aria-label={o.inbox.title} className="mt-5 flex flex-wrap gap-2">
        {TABS.map((k) => (
          <Link
            key={k}
            role="tab"
            aria-selected={tab === k}
            href={k === 'new' ? '/org' : `/org?tab=${k}`}
            className={cn(
              'inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-sm font-semibold',
              tab === k ? 'bg-brand text-brand-fg' : 'border border-line bg-surface text-ink hover:bg-surface-muted',
            )}
          >
            {o.inbox.tabs[k]}
            <span className={cn('rounded-full px-2 text-xs', tab === k ? 'bg-brand-fg/20' : 'bg-surface-muted')}>{count(k)}</span>
          </Link>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="mt-6 rounded-3xl border border-line bg-surface p-8 text-center text-ink-muted">{o.inbox.empty[tab]}</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {shown.map((i) => (
            <li key={i.id}>
              <Link
                href={`/org/referrals/${i.id}`}
                className={cn(
                  'flex flex-wrap items-center justify-between gap-3 rounded-3xl border bg-surface p-4 hover:bg-surface-muted',
                  i.urgent && tab !== 'done' ? 'border-sos' : 'border-line',
                )}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold tracking-wider text-ink">{i.code}</span>
                    {i.urgent && tab !== 'done' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-sos px-2.5 py-0.5 text-xs font-semibold text-brand-fg">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        {o.inbox.urgent}
                      </span>
                    )}
                    <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', PRIORITY_BADGE[i.priority])}>{t.myCases.priority[i.priority]}</span>
                    <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', statusBadge(i.status))}>{statusLabel(i.status)}</span>
                    {i.overdue && <span className="rounded-full bg-sos-soft px-2.5 py-0.5 text-xs font-semibold text-sos">{o.inbox.overdue}</span>}
                  </div>
                  <p className="mt-1 text-sm text-ink">
                    {needLabel(i.need)}
                    {i.serviceName && <span className="text-ink-muted"> · {i.serviceName}</span>}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {o.inbox.received.replace('{time}', when(i.createdAt))}
                    {i.dueAt && tab !== 'done' && <> · {o.inbox.due.replace('{time}', when(i.dueAt))}</>}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {i.unread > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-lavender-soft px-2.5 py-0.5 text-xs font-medium text-ink">
                      <MessageSquare className="h-3 w-3" aria-hidden="true" />
                      {o.inbox.unread.replace('{n}', String(i.unread))}
                    </span>
                  )}
                  <span className="text-sm font-semibold text-brand">{o.inbox.open}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
