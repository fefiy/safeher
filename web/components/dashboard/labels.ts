import type { AbuseType, AlertTrigger, CaseStatus, UrgencyLevel } from '@/lib/contract';

export const ABUSE_LABEL: Record<AbuseType, string> = {
  physical: 'Physical',
  sexual: 'Sexual',
  emotional: 'Emotional',
  economic: 'Economic',
  online: 'Online',
};

export const STATUS_LABEL: Record<CaseStatus, string> = {
  received: 'Received',
  contacted: 'Contacted',
  supported: 'Supported',
  closed: 'Closed',
};

export const STATUS_HINT: Record<CaseStatus, string> = {
  received: 'New — nobody has reached out yet',
  contacted: 'You have spoken to her safely',
  supported: 'She is getting help from your service',
  closed: 'Finished, or closed at her request',
};

export const URGENCY_LABEL: Record<UrgencyLevel, string> = { high: 'High', medium: 'Medium', low: 'Low' };

export const TRIGGER_LABEL: Record<AlertTrigger, string> = {
  button: 'SOS button',
  power: 'Power button ×3',
  codeword: 'Voice code word',
};

export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

export function formatDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function duration(fromIso: string, toIso: string | null, now = Date.now()): string {
  const ms = (toIso ? new Date(toIso).getTime() : now) - new Date(fromIso).getTime();
  const m = Math.max(0, Math.round(ms / 60_000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
