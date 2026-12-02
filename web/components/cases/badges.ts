export const PRIORITY_BADGE = {
  critical: 'bg-sos-soft text-sos',
  high: 'bg-peach-soft text-peach',
  normal: 'bg-mint-soft text-mint',
} as const;

/** Badge colour for a referral status. */
export function statusBadge(status: string): string {
  if (status === 'suggested') return 'bg-lavender-soft text-lavender';
  if (status === 'completed' || status === 'supported') return 'bg-mint-soft text-mint';
  if (status === 'paused') return 'bg-surface-muted text-ink-muted';
  if (status === 'closed' || status === 'declined' || status === 'not_reached') return 'bg-surface-muted text-ink-muted';
  if (status === 'accepted' || status === 'contacted') return 'bg-brand-soft text-brand';
  return 'bg-peach-soft text-peach';
}
