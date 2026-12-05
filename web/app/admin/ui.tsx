import type { Dictionary } from '@/lib/i18n/dictionaries';
import type { OrgStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

const STATUS_STYLE: Record<OrgStatus, string> = {
  pending: 'bg-peach-soft text-ink',
  verified: 'bg-mint-soft text-ink',
  suspended: 'bg-sos-soft text-sos',
};

export function OrgStatusBadge({ status, t }: { status: OrgStatus; t: Dictionary['admin'] }) {
  return (
    <span className={cn('inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium', STATUS_STYLE[status])}>
      {t.status[status]}
    </span>
  );
}

export function NeedBadges({ needs, t }: { needs: string[]; t: Dictionary['admin'] }) {
  if (!needs.length) return <span className="text-xs text-ink-muted">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {needs.map((n) => (
        <span key={n} className="rounded-full bg-lavender-soft px-2 py-0.5 text-xs text-ink">
          {t.needs[n as keyof Dictionary['admin']['needs']] ?? n}
        </span>
      ))}
    </span>
  );
}
