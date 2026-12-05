// Server-side helpers for building a case plan (Create referral, My cases, portal).
import { NEED_SERVICE_TYPES, type NeedOption, type ReferralDraft } from '@/lib/referral';
import type { Priority, PublicService } from '@/lib/types';

export const HOUR = 3_600_000;

/** Pick a service for a need: the one she chose if it fits, else 24h places first for urgent needs. */
export function chooseService(
  need: NeedOption,
  services: PublicService[],
  preferredId: string | null,
  urgent: boolean,
): PublicService | null {
  const types = NEED_SERVICE_TYPES[need];
  const fits = services.filter((s) => types.includes(s.category));
  const preferred = fits.find((s) => s.id === preferredId || s.slug === preferredId);
  if (preferred) return preferred;
  const ranked = [...fits].sort((a, b) => {
    const typeRank = types.indexOf(a.category) - types.indexOf(b.category);
    if (urgent && a.open24h !== b.open24h) return a.open24h ? -1 : 1;
    if (typeRank !== 0) return typeRank;
    return Number(Boolean(b.lastVerifiedAt)) - Number(Boolean(a.lastVerifiedAt));
  });
  return ranked[0] ?? null;
}

export function needPriority(need: NeedOption, casePriority: Priority, draft: ReferralDraft): Priority {
  if (casePriority === 'critical') {
    if (need === 'health') return draft.abuseTypes.includes('sexual') || draft.injured === 'yes' ? 'critical' : 'high';
    if (draft.inDanger && (need === 'shelter' || need === 'police')) return 'critical';
    return 'high';
  }
  if (casePriority === 'high' && need === 'health') return 'high';
  return 'normal';
}

export const DUE_HOURS: Record<Priority, number> = { critical: 2, high: 24, normal: 72 };

