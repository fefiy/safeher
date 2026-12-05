import 'server-only';
// Team C: organisation staff (role `provider`). They see only referrals sent to a service of
// their own organisation. Lists use the service key with that filter and return reference
// fields only (case code, need, priority, status, times) — never story text. One referral
// with the story fields goes through get_case_for_staff with their own session (consent
// filter + access log), via getStaffCase.
import { getStaff, getStaffCase, referralOptions, type ReferralOption, type Staff, type StaffCase } from '@/lib/portal';
import { NEED_OPTIONS, type NeedOption } from '@/lib/referral';
import { createAdminClient } from '@/lib/supabase/server';
import type { Priority, ReferralStatus, ServiceType } from '@/lib/types';

type Row = Record<string, unknown>;
const PRIORITY_RANK: Record<Priority, number> = { critical: 0, high: 1, normal: 2 };

export const ORG_TABS = {
  new: ['sent', 'received'],
  active: ['accepted', 'contacted', 'not_reached', 'paused'],
  done: ['completed', 'declined', 'closed'],
} as const satisfies Record<string, readonly string[]>;
export type OrgTab = keyof typeof ORG_TABS;

/** The signed-in organisation staff member, or null. */
export async function getOrgStaff(): Promise<Staff | null> {
  const staff = await getStaff();
  if (!staff || staff.profile.role !== 'provider' || !staff.profile.org_id) return null;
  return staff;
}

export async function orgServiceIds(orgId: string | null): Promise<string[]> {
  if (!orgId) return [];
  const { data } = await createAdminClient().from('services').select('id').eq('org_id', orgId);
  return (data ?? []).map((s) => String(s.id));
}

export async function orgName(orgId: string | null): Promise<string | null> {
  if (!orgId) return null;
  const { data } = await createAdminClient().from('organizations').select('name').eq('id', orgId).maybeSingle<{ name: string }>();
  return data?.name ?? null;
}

// ---------------------------------------------------------------------------
// Inbox
// ---------------------------------------------------------------------------
export interface OrgReferralItem {
  id: string;
  code: string;
  need: NeedOption | null;
  priority: Priority;
  status: ReferralStatus;
  urgent: boolean;
  dueAt: string | null;
  overdue: boolean;
  healthDeadline: string | null;
  createdAt: string;
  serviceName: string | null;
  /** Messages from the case admin in this referral's thread that nobody here has read. */
  unread: number;
}

export function tabOf(status: string): OrgTab {
  if ((ORG_TABS.new as readonly string[]).includes(status)) return 'new';
  if ((ORG_TABS.done as readonly string[]).includes(status)) return 'done';
  return 'active';
}

/** Referrals to this organisation's services (never `suggested` ones): urgent first, then priority, then due time. */
export async function listOrgReferrals(staff: Staff): Promise<OrgReferralItem[]> {
  const ids = await orgServiceIds(staff.profile.org_id);
  if (ids.length === 0) return [];
  const db = createAdminClient();
  const { data } = await db
    .from('referrals')
    .select('id, need, status, priority, urgent, due_at, created_at, service_id, services(name), reports(case_code, priority, health_deadline)')
    .in('service_id', ids)
    .neq('status', 'suggested')
    .order('created_at', { ascending: false })
    .limit(300);
  const rows = (data ?? []) as Row[];

  const unread = new Map<string, number>();
  if (rows.length) {
    const { data: msgs } = await db
      .from('case_messages')
      .select('referral_id, sender_id, profiles(org_id)')
      .in('referral_id', rows.map((r) => String(r.id)))
      .is('read_at', null);
    for (const m of (msgs ?? []) as Row[]) {
      // From the other side = not someone of this organisation.
      if (((m.profiles as Row | null)?.org_id ?? null) === staff.profile.org_id) continue;
      const k = String(m.referral_id);
      unread.set(k, (unread.get(k) ?? 0) + 1);
    }
  }

  const now = Date.now();
  const items = rows.map((x): OrgReferralItem => {
    const r = (x.reports ?? {}) as Row;
    const status = x.status as ReferralStatus;
    const dueAt = (x.due_at as string | null) ?? null;
    return {
      id: String(x.id),
      code: String(r.case_code ?? ''),
      need: (x.need ?? null) as NeedOption | null,
      priority: (x.priority ?? r.priority ?? 'normal') as Priority,
      status,
      urgent: x.urgent === true,
      dueAt,
      overdue: tabOf(status) !== 'done' && !!dueAt && new Date(dueAt).getTime() < now,
      healthDeadline: (r.health_deadline as string | null) ?? null,
      createdAt: String(x.created_at ?? ''),
      serviceName: ((x.services as Row | null)?.name as string | undefined) ?? null,
      unread: unread.get(String(x.id)) ?? 0,
    };
  });
  return items.sort((a, b) => {
    if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
    const p = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (p) return p;
    const da = a.dueAt ? new Date(a.dueAt).getTime() : Infinity;
    const dbb = b.dueAt ? new Date(b.dueAt).getTime() : Infinity;
    if (da !== dbb) return da - dbb;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

/** Newest referral of this case to this organisation (for links that carry only a case code). */
export async function orgReferralForCase(staff: Staff, code: string): Promise<string | null> {
  const ids = await orgServiceIds(staff.profile.org_id);
  if (ids.length === 0) return null;
  const db = createAdminClient();
  const { data: report } = await db.from('reports').select('id').eq('case_code', code.trim().toUpperCase().slice(0, 40)).maybeSingle<{ id: string }>();
  if (!report) return null;
  const { data } = await db
    .from('referrals')
    .select('id')
    .eq('report_id', report.id)
    .in('service_id', ids)
    .neq('status', 'suggested')
    .order('created_at', { ascending: false })
    .limit(1);
  return data?.[0] ? String(data[0].id) : null;
}

// ---------------------------------------------------------------------------
// One referral
// ---------------------------------------------------------------------------
export interface OrgReferralRow {
  id: string;
  reportId: string;
  code: string;
  need: NeedOption | null;
  status: ReferralStatus;
  priority: Priority;
  urgent: boolean;
  serviceId: string;
}

/** The referral, only if it was sent to a service of this staff member's organisation. */
export async function ownReferral(staff: Staff, referralId: string): Promise<OrgReferralRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(referralId)) return null;
  const ids = await orgServiceIds(staff.profile.org_id);
  if (ids.length === 0) return null;
  const { data } = await createAdminClient()
    .from('referrals')
    .select('id, report_id, need, status, priority, urgent, service_id, reports(case_code)')
    .eq('id', referralId)
    .in('service_id', ids)
    .neq('status', 'suggested')
    .maybeSingle<Row>();
  if (!data) return null;
  return {
    id: String(data.id),
    reportId: String(data.report_id),
    code: String((data.reports as Row | null)?.case_code ?? ''),
    need: (data.need ?? null) as NeedOption | null,
    status: data.status as ReferralStatus,
    priority: (data.priority ?? 'normal') as Priority,
    urgent: data.urgent === true,
    serviceId: String(data.service_id),
  };
}

export interface OrgReferralView {
  referral: OrgReferralRow;
  case: StaffCase;
  /** The plan entry for this referral (service, due time…). */
  entry: StaffCase['plan'][number] | null;
}

/**
 * One referral with the case fields she consented to for this need. The ownership check
 * comes first; then get_case_for_staff (own session) filters the fields and writes access_log.
 */
export async function getOrgReferral(staff: Staff, referralId: string): Promise<OrgReferralView | null> {
  const referral = await ownReferral(staff, referralId);
  if (!referral) return null;
  const c = await getStaffCase(staff, referral.code);
  if (!c) return null;
  return { referral, case: c, entry: c.plan.find((p) => p.id === referral.id) ?? null };
}

/** Where an onward referral may go, per need: approved services of verified organisations covering it. */
export async function onwardOptions(excludeServiceId: string): Promise<Record<NeedOption, ReferralOption[]>> {
  const all = await referralOptions(true);
  const out = {} as Record<NeedOption, ReferralOption[]>;
  for (const need of NEED_OPTIONS) out[need] = (all[need] ?? []).filter((o) => o.id !== excludeServiceId);
  return out;
}

// ---------------------------------------------------------------------------
// The organisation's services (C5)
// ---------------------------------------------------------------------------
export interface OrgService {
  id: string;
  name: string;
  category: ServiceType;
  description: string | null;
  address: string;
  phone: string;
  hours: string;
  open24h: boolean;
  lat: number;
  lng: number;
  active: boolean;
  reviewStatus: 'proposed' | 'approved' | 'rejected';
  reviewNote: string | null;
}

export async function listOrgServices(staff: Staff): Promise<OrgService[]> {
  if (!staff.profile.org_id) return [];
  const { data } = await createAdminClient()
    .from('services')
    .select('id, name, category, description, address, phone, hours, open_24h, lat, lng, active, review_status, review_note')
    .eq('org_id', staff.profile.org_id)
    .order('name');
  return ((data ?? []) as Row[]).map((s) => ({
    id: String(s.id),
    name: String(s.name),
    category: s.category as ServiceType,
    description: (s.description as string | null) ?? null,
    address: String(s.address ?? ''),
    phone: String(s.phone ?? ''),
    hours: String(s.hours ?? ''),
    open24h: s.open_24h === true,
    lat: Number(s.lat),
    lng: Number(s.lng),
    active: s.active === true,
    reviewStatus: (s.review_status ?? 'approved') as OrgService['reviewStatus'],
    reviewNote: (s.review_note as string | null) ?? null,
  }));
}

/** Open Ask-a-lawyer questions, for the link shown to legal organisations. */
export async function openQuestionCount(): Promise<number> {
  const { count } = await createAdminClient().from('legal_questions').select('id', { count: 'exact', head: true }).eq('status', 'open');
  return count ?? 0;
}
