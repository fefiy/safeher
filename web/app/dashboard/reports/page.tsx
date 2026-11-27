'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronRight, Inbox, MapPin, RefreshCw, Search, Siren } from 'lucide-react';
import { StatusBadge, UrgencyBadge } from '@/components/dashboard/badges';
import { ABUSE_LABEL, STATUS_LABEL, timeAgo } from '@/components/dashboard/labels';
import type { CaseStatus, UrgencyLevel } from '@/lib/contract';
import { source } from '@/lib/dashboard/source';
import { STATUS_ORDER, URGENCY_ORDER, type InboxItem } from '@/lib/dashboard/types';
import { cn } from '@/lib/utils';

type StatusFilter = CaseStatus | 'open' | 'all';

export default function ReportsPage() {
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [error, setError] = useState(false);
  const [status, setStatus] = useState<StatusFilter>('open');
  const [urgency, setUrgency] = useState<UrgencyLevel | 'all'>('all');
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    try {
      setItems(await source.inbox());
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    source.inbox().then(
      (v) => alive && setItems(v),
      () => alive && setError(true),
    );
    return () => {
      alive = false;
    };
  }, []);

  const counts = useMemo(() => {
    const c: Record<StatusFilter, number> = { open: 0, all: 0, received: 0, contacted: 0, supported: 0, closed: 0 };
    for (const i of items ?? []) {
      c.all += 1;
      c[i.status] += 1;
      if (i.status !== 'closed') c.open += 1;
    }
    return c;
  }, [items]);

  const shown = useMemo(() => {
    const q = query.trim().toUpperCase().replace(/^SS-?/, '');
    return (items ?? [])
      .filter((i) => (status === 'all' ? true : status === 'open' ? i.status !== 'closed' : i.status === status))
      .filter((i) => urgency === 'all' || i.urgency === urgency)
      .filter((i) => !q || i.caseCode.replace('SS-', '').includes(q))
      .sort(
        (a, b) =>
          URGENCY_ORDER.indexOf(a.urgency) - URGENCY_ORDER.indexOf(b.urgency) ||
          STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) ||
          b.createdAt.localeCompare(a.createdAt),
      );
  }, [items, status, urgency, query]);

  const tabs: Array<{ id: StatusFilter; label: string }> = [
    { id: 'open', label: 'Open' },
    ...STATUS_ORDER.map((s) => ({ id: s as StatusFilter, label: STATUS_LABEL[s] })),
    { id: 'all', label: 'All' },
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Cases</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Reports sent to your service, high urgency first.{counts.received > 0 ? ` ${counts.received} new.` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-2 rounded-2xl border border-line bg-surface px-3.5 py-2 text-sm font-medium text-ink hover:bg-surface-muted"
        >
          <RefreshCw className="size-4" aria-hidden /> Refresh
        </button>
      </div>

      <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div role="tablist" aria-label="Filter by status" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={status === t.id}
              onClick={() => setStatus(t.id)}
              className={cn(
                'shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
                status === t.id ? 'bg-ink text-canvas' : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
              )}
            >
              {t.label}
              <span className="ml-1.5 text-xs opacity-70">{counts[t.id]}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <label className="relative flex-1 xl:w-56 xl:flex-none">
            <span className="sr-only">Search by case code</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Case code, e.g. 4821"
              className="h-10 w-full rounded-2xl border border-line bg-surface pl-9 pr-3 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/25"
            />
          </label>
          <label>
            <span className="sr-only">Urgency</span>
            <select
              value={urgency}
              onChange={(e) => setUrgency(e.target.value as UrgencyLevel | 'all')}
              className="h-10 rounded-2xl border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-brand"
            >
              <option value="all">Any urgency</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </label>
        </div>
      </div>

      {error ? (
        <div role="alert" className="flex items-center justify-between rounded-2xl bg-sos-soft px-4 py-3 text-sm text-sos">
          Could not load cases.
          <button type="button" onClick={load} className="font-semibold underline-offset-2 hover:underline">
            Try again
          </button>
        </div>
      ) : items === null ? (
        <SkeletonRows />
      ) : shown.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-line bg-surface px-6 py-16 text-center">
          <Inbox className="mb-3 size-8 text-ink-muted" aria-hidden />
          <p className="font-semibold text-ink">{items.length === 0 ? 'No cases yet' : 'No cases match these filters'}</p>
          <p className="mt-1 text-sm text-ink-muted">
            {items.length === 0
              ? 'When someone asks your service for help, her report appears here.'
              : 'Try another status or clear the search.'}
          </p>
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-3xl border border-line bg-surface md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-surface-muted/60 text-xs uppercase tracking-wider text-ink-muted">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">Urgency</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Case</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Type</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Received</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-5 py-3"><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shown.map((i) => (
                  <tr key={i.referralId} className="group relative transition-colors hover:bg-surface-muted/60">
                    <td className="px-5 py-4"><UrgencyBadge urgency={i.urgency} /></td>
                    <td className="px-5 py-4">
                      <Link
                        href={`/dashboard/reports/${i.referralId}`}
                        className="font-mono font-semibold text-ink after:absolute after:inset-0 focus:outline-none focus-visible:after:ring-2 focus-visible:after:ring-brand"
                      >
                        {i.caseCode}
                      </Link>
                      {i.locationLabel ? (
                        <span className="mt-0.5 flex items-center gap-1 text-xs text-ink-muted">
                          <MapPin className="size-3" aria-hidden /> {i.locationLabel}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-5 py-4 text-ink"><TypeCell item={i} /></td>
                    <td className="whitespace-nowrap px-5 py-4 text-ink-muted" title={new Date(i.createdAt).toLocaleString()}>
                      {timeAgo(i.createdAt)}
                    </td>
                    <td className="px-5 py-4"><StatusBadge status={i.status} /></td>
                    <td className="px-5 py-4 text-right">
                      <ChevronRight className="ml-auto size-4 text-ink-muted transition group-hover:translate-x-0.5" aria-hidden />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {shown.map((i) => (
              <li key={i.referralId}>
                <Link
                  href={`/dashboard/reports/${i.referralId}`}
                  className="block rounded-3xl border border-line bg-surface p-4 active:bg-surface-muted"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-base font-semibold text-ink">{i.caseCode}</span>
                    <UrgencyBadge urgency={i.urgency} />
                  </div>
                  <div className="mt-2 text-sm text-ink"><TypeCell item={i} /></div>
                  <div className="mt-3 flex items-center justify-between text-xs text-ink-muted">
                    <span>{timeAgo(i.createdAt)}</span>
                    <StatusBadge status={i.status} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function TypeCell({ item }: { item: InboxItem }) {
  if (item.fromSos) {
    return (
      <span className="inline-flex items-center gap-1.5 font-medium text-sos">
        <Siren className="size-3.5" aria-hidden /> From SOS recording
      </span>
    );
  }
  return <span>{item.abuseType ? ABUSE_LABEL[item.abuseType] : '—'}</span>;
}

function SkeletonRows() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading cases">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-3xl bg-surface-muted" />
      ))}
    </div>
  );
}
