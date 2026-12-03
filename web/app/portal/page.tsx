import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AlertTriangle, ArrowUpRight, Clock, Radio } from 'lucide-react';
import { PRIORITY_BADGE, statusBadge } from '@/components/cases/badges';
import { Countdown } from '@/components/cases/countdown';
import { getT } from '@/lib/i18n/server';
import { getInbox, getStaff, seesWholeCases, type InboxItem } from '@/lib/portal';
import { NEED_OPTIONS } from '@/lib/referral';
import { cn } from '@/lib/utils';
import { InboxRealtime, OpenByCode } from './portal-client';

export const metadata = { title: 'Staff portal' };
export const dynamic = 'force-dynamic';

function stillOpen(deadline: string | null) {
  return deadline && new Date(deadline).getTime() > Date.now() ? deadline : null;
}

export default async function PortalInbox() {
  const staff = await getStaff();
  if (!staff) redirect('/login?next=/portal');
  const { t, locale } = await getT();
  const p = t.portal;
  const role = staff.profile.role;
  const needLabel = (n: string | null) => (n ? (t.referral.needs.options as Record<string, { label: string }>)[n]?.label ?? n : '—');
  const statusLabel = (s: string) => (t.referral.result.status as Record<string, string>)[s] ?? s;
  const when = (iso: string) =>
    new Date(iso).toLocaleString(locale === 'en' ? 'en-GB' : locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const needs = NEED_OPTIONS.map((n) => ({ need: n, label: needLabel(n) }));

  if (role === 'coordinator') {
    return (
      <div className="rounded-3xl border border-line bg-surface p-8 text-center">
        <p className="text-ink-muted">{p.inbox.coordinatorHint}</p>
        <Link href="/portal/stats" className="mt-4 inline-flex h-11 items-center rounded-2xl bg-brand px-4 font-semibold text-brand-fg">
          {p.inbox.openStats}
        </Link>
      </div>
    );
  }

  const items = await getInbox(staff);
  const critical = items.filter((i) => i.priority === 'critical' && !i.closed && stillOpen(i.healthDeadline));
  const pinned = new Set(critical.map((i) => i.key));
  const rest = items.filter((i) => !pinned.has(i.key));

  const Row = ({ i }: { i: InboxItem }) => (
    <li>
      <Link
        href={`/portal/cases/${encodeURIComponent(i.code)}`}
        className={cn('flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-surface p-4 transition-colors hover:bg-surface-muted', i.overdue ? 'border-sos' : 'border-line', i.closed && 'opacity-60')}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono font-semibold tracking-wider text-ink">{i.code}</span>
            <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', PRIORITY_BADGE[i.priority])}>{t.myCases.priority[i.priority]}</span>
            {i.overdue && <span className="rounded-full bg-sos px-2 py-0.5 text-xs font-semibold text-brand-fg">{p.inbox.overdue}</span>}
            {i.escalated && <span className="rounded-full bg-peach-soft px-2 py-0.5 text-xs font-semibold text-peach">{p.inbox.escalated}</span>}
            {i.assignedToMe && <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand">{p.inbox.assignedToMe}</span>}
            {seesWholeCases(role) && i.unassigned && <span className="rounded-full bg-lavender-soft px-2 py-0.5 text-xs font-medium text-ink">{p.inbox.unassigned}</span>}
            {i.closed && <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs text-ink-muted">{p.inbox.closed}</span>}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {i.needs.map((n, k) => (
              <span key={k} className={cn('rounded-full px-2 py-0.5 text-xs', statusBadge(n.status))}>
                {needLabel(n.need)} · {statusLabel(n.status)}
              </span>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-3 text-sm text-ink-muted">
          {i.dueAt && (
            <span className={cn('inline-flex items-center gap-1', i.overdue && 'font-semibold text-sos')}>
              <Clock className="h-4 w-4" aria-hidden="true" />
              {p.inbox.due.replace('{time}', when(i.dueAt))}
            </span>
          )}
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </div>
      </Link>
    </li>
  );

  return (
    <div>
      <InboxRealtime userId={staff.userId} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{p.inbox.title}</h1>
          <p className="mt-1 text-sm text-ink-muted">{seesWholeCases(role) ? p.inbox.leadCases : p.inbox.leadOrg}</p>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-mint">
          <Radio className="h-3.5 w-3.5" aria-hidden="true" />
          {p.inbox.live}
        </span>
      </div>

      {critical.length > 0 && (
        <section className="mt-6 grid gap-3 md:grid-cols-2">
          {critical.map((i) => (
            <Link
              key={i.key}
              href={`/portal/cases/${encodeURIComponent(i.code)}`}
              className="rounded-3xl border-2 border-sos bg-sos-soft p-4 hover:opacity-95"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-mono font-semibold tracking-wider text-sos">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  {i.code}
                </span>
                <span className="text-xs text-ink-muted">{when(i.createdAt)}</span>
              </div>
              <p className="mt-1 text-sm text-ink">{i.needs.map((n) => `${needLabel(n.need)} · ${statusLabel(n.status)}`).join(' — ')}</p>
              <div className="mt-3">
                <Countdown deadline={i.healthDeadline!} template={t.referral.result.hours} label={p.inbox.health72} />
              </div>
            </Link>
          ))}
        </section>
      )}

      {rest.length === 0 && critical.length === 0 ? (
        <p className="mt-6 rounded-3xl border border-dashed border-line bg-surface p-8 text-center text-ink-muted">{p.inbox.empty}</p>
      ) : (
        <ul className="mt-6 space-y-2">
          {rest.map((i) => (
            <Row key={i.key} i={i} />
          ))}
        </ul>
      )}

      <div className="mt-10">
        <OpenByCode t={p.open} needs={needs} />
      </div>
    </div>
  );
}
