// Create referral (W4): the draft she builds step by step. Shared by client and server.
import { z } from 'zod';
import type { Need, ServiceType } from '@/lib/types';

export const ABUSE_TYPES = ['physical', 'sexual', 'emotional', 'economic', 'online'] as const;
export type AbuseType = (typeof ABUSE_TYPES)[number];

export const WHEN_OPTIONS = ['today', 'yesterday', 'days_2_3', 'longer', 'unknown'] as const;
export type WhenOption = (typeof WHEN_OPTIONS)[number];

export const INJURED_OPTIONS = ['yes', 'no', 'unsure'] as const;

/** Needs offered to her, in the order shown. The order is display only: the plan is not a sequence. */
export const NEED_OPTIONS = ['health', 'psychosocial', 'legal', 'police', 'shelter', 'livelihood'] as const satisfies readonly Need[];
export type NeedOption = (typeof NEED_OPTIONS)[number];

/** Parts of her report a service may see. Matches the consents.fields check constraint. */
export const CONSENT_FIELDS = ['what_happened', 'when', 'injuries', 'description', 'name'] as const;
export type ConsentField = (typeof CONSENT_FIELDS)[number];

/** Sensible defaults a social worker would suggest; she can change every one. */
export const DEFAULT_CONSENT: Record<NeedOption, ConsentField[]> = {
  health: ['what_happened', 'when', 'injuries', 'name'],
  psychosocial: ['what_happened', 'name'],
  legal: ['what_happened', 'when', 'description', 'name'],
  police: ['what_happened', 'when', 'injuries', 'description', 'name'],
  shelter: ['name'],
  livelihood: ['name'],
};

/** Which services can meet each need (services.category values). First match wins. */
export const NEED_SERVICE_TYPES: Record<NeedOption, ServiceType[]> = {
  health: ['one_stop', 'health'],
  psychosocial: ['psychosocial', 'one_stop'],
  legal: ['legal'],
  police: ['police', 'protection'],
  shelter: ['shelter'],
  livelihood: ['livelihood', 'association'],
};

export const referralDraftSchema = z.object({
  inDanger: z.boolean(),
  abuseTypes: z.array(z.enum(ABUSE_TYPES)).min(1),
  when: z.enum(WHEN_OPTIONS),
  injured: z.enum(INJURED_OPTIONS),
  needs: z.array(z.enum(NEED_OPTIONS)).min(1),
  consent: z.partialRecord(z.enum(NEED_OPTIONS), z.array(z.enum(CONSENT_FIELDS))),
  description: z.string().max(5000),
  safeContact: z.enum(['in_app_only', 'email_ok']),
  serviceId: z.string().max(100).nullable(),
  viaVoice: z.boolean(),
});
export type ReferralDraft = z.infer<typeof referralDraftSchema>;

export function emptyDraft(serviceId: string | null = null): ReferralDraft {
  return {
    inDanger: false,
    abuseTypes: [],
    when: 'unknown',
    injured: 'unsure',
    needs: [],
    consent: {},
    description: '',
    safeContact: 'in_app_only',
    serviceId,
    viaVoice: false,
  };
}

/** Hours ago used for each answer. Errs towards "recent" so the 72h window is never missed. */
const HOURS_AGO: Record<Exclude<WhenOption, 'unknown'>, number> = {
  today: 2,
  yesterday: 20,
  days_2_3: 48,
  longer: 24 * 14,
};

export function occurredAt(when: WhenOption, now = Date.now()): Date | null {
  return when === 'unknown' ? null : new Date(now - HOURS_AGO[when] * 3_600_000);
}

/** Same rule as the database trigger: sexual violence within 72 hours (or time unknown). */
export function needsUrgentHealthCare(d: Pick<ReferralDraft, 'abuseTypes' | 'when'>): boolean {
  return d.abuseTypes.includes('sexual') && d.when !== 'longer';
}

// ---------------------------------------------------------------------------
// What the AI may pre-fill from her story (never consent, never submit).
// ---------------------------------------------------------------------------
export const extractionSchema = z.object({
  abuseTypes: z.array(z.enum(ABUSE_TYPES)).default([]),
  when: z.enum(WHEN_OPTIONS).nullable().default(null),
  injured: z.enum(INJURED_OPTIONS).nullable().default(null),
  needs: z.array(z.enum(NEED_OPTIONS)).default([]),
  inDanger: z.boolean().nullable().default(null),
});
export type Extraction = z.infer<typeof extractionSchema>;

/** sessionStorage key the Assist bot uses to hand her story to Create referral (read once, then removed). */
export const STORY_HANDOFF_KEY = 'safeher:story';
