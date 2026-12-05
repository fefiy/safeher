import type { Alert, LegalQuestion, Referral, Report, Service, TrustedContact, User } from '@/lib/contract';

/* Database rows (snake_case) → API contract types (camelCase). */

export type Row = Record<string, unknown>;

const s = (v: unknown) => (v == null ? null : String(v));

export function toUser(r: Row): User {
  return {
    id: String(r.id),
    phone: String(r.phone),
    name: s(r.name),
    language: r.language as User['language'],
    createdAt: String(r.created_at),
  };
}

export function toContact(r: Row): TrustedContact {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    name: String(r.name),
    phone: String(r.phone),
    order: Number(r.order) as 1 | 2 | 3,
    confirmed: Boolean(r.confirmed),
  };
}

export function toAlert(r: Row): Alert {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    trigger: r.trigger as Alert['trigger'],
    status: r.status as Alert['status'],
    trackingToken: String(r.tracking_token),
    startedAt: String(r.started_at),
    endedAt: s(r.ended_at),
  };
}

export function toReport(r: Row): Report {
  return {
    id: String(r.id),
    caseCode: String(r.case_code),
    userId: s(r.user_id),
    abuseType: r.abuse_type as Report['abuseType'],
    description: String(r.description ?? ''),
    occurredAt: String(r.occurred_at ?? r.created_at),
    location: r.lat != null && r.lng != null ? { lat: Number(r.lat), lng: Number(r.lng) } : null,
    locationLabel: s(r.location_label),
    consent: r.consent as Report['consent'],
    urgency: r.urgency as Report['urgency'],
    status: r.status as Report['status'],
    createdAt: String(r.created_at),
  };
}

// The website added categories (one_stop, police, shelter, ...). The mobile app only knows
// these four, so each new one is shown as the closest of them.
const MOBILE_CATEGORY: Record<string, Service['category']> = {
  health: 'health',
  one_stop: 'health',
  legal: 'legal',
  psychosocial: 'psychosocial',
  association: 'psychosocial',
  livelihood: 'psychosocial',
  protection: 'protection',
  police: 'protection',
  shelter: 'protection',
};

export function mobileCategory(category: unknown): Service['category'] {
  return MOBILE_CATEGORY[String(category)] ?? 'protection';
}

export function toService(r: Row): Service {
  return {
    id: String(r.id),
    name: String(r.name),
    category: mobileCategory(r.category),
    address: String(r.address ?? ''),
    phone: String(r.phone ?? ''),
    hours: String(r.hours ?? ''),
    location: { lat: Number(r.lat), lng: Number(r.lng) },
    ...(r.distance_meters != null ? { distanceMeters: Math.round(Number(r.distance_meters)) } : {}),
  };
}

export function toReferral(r: Row): Referral {
  return {
    id: String(r.id),
    reportId: String(r.report_id),
    serviceId: String(r.service_id),
    status: r.status as Referral['status'],
    updatedAt: String(r.updated_at),
    note: s(r.note),
  };
}

export function toLegalQuestion(r: Row): LegalQuestion {
  return {
    id: String(r.id),
    code: String(r.code),
    language: r.language as LegalQuestion['language'],
    question: String(r.question),
    aiAnswer: s(r.ai_answer),
    status: r.status as LegalQuestion['status'],
    lawyerAnswer: s(r.lawyer_answer),
    answeredBy: s(r.answered_by_profile) ?? s(r.answered_by),
    createdAt: String(r.created_at),
  };
}
