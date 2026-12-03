import type { CaseStatus, UrgencyLevel } from '@/lib/contract';
import { cn } from '@/lib/utils';
import { STATUS_LABEL, URGENCY_LABEL } from './labels';

const URGENCY_STYLE: Record<UrgencyLevel, string> = {
  high: 'bg-sos-soft text-sos ring-sos/30',
  medium: 'bg-peach-soft text-peach ring-peach/30',
  low: 'bg-mint-soft text-mint ring-mint/30',
};

const STATUS_STYLE: Record<CaseStatus, string> = {
  received: 'bg-brand-soft text-brand',
  contacted: 'bg-lavender-soft text-lavender',
  supported: 'bg-mint-soft text-mint',
  closed: 'bg-surface-muted text-ink-muted',
};

export function UrgencyBadge({ urgency, className }: { urgency: UrgencyLevel; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset',
        URGENCY_STYLE[urgency],
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {URGENCY_LABEL[urgency]}
      <span className="sr-only"> urgency</span>
    </span>
  );
}

export function StatusBadge({ status, className }: { status: CaseStatus; className?: string }) {
  return (
    <span className={cn('inline-flex rounded-full px-2.5 py-1 text-xs font-semibold', STATUS_STYLE[status], className)}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function LiveDot({ className }: { className?: string }) {
  return (
    <span className={cn('relative inline-flex size-2.5', className)} aria-hidden>
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-sos opacity-60" />
      <span className="relative inline-flex size-2.5 rounded-full bg-sos" />
    </span>
  );
}
