'use server';

import fs from 'node:fs/promises';
import path from 'node:path';
import { revalidatePath } from 'next/cache';
import { DUE_HOURS, HOUR, chooseService, needPriority } from '@/lib/case-plan';
import { hashLinkCode, newLinkCode } from '@/lib/link-code';
import { findReport, getStaff, hasFullAccess, orgReferralIds, type Staff } from '@/lib/portal';
import {
  ABUSE_TYPES,
  CONSENT_FIELDS,
  INJURED_OPTIONS,
  NEED_OPTIONS,
  NEED_SERVICE_TYPES,
  WHEN_OPTIONS,
  occurredAt,
  type ConsentField,
  type NeedOption,
  type ReferralDraft,
} from '@/lib/referral';
import { getServices } from '@/lib/services';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import type { Priority } from '@/lib/types';
import { z } from 'zod';

export type PortalResult<T = object> = ({ ok: true } & T) | { ok: false; error: 'auth' | 'forbidden' | 'not_found' | 'invalid' | 'failed' };

type Db = ReturnType<typeof createAdminClient>;

async function event(db: Db, reportId: string, staffId: string, type: string, data: Record<string, unknown> = {}) {
  await db.from('case_events').insert({ report_id: reportId, actor_id: staffId, actor_kind: 'staff', type, data });
}

function refresh(code?: string) {
  revalidatePath('/portal');
  if (code) revalidatePath(`/portal/cases/${encodeURIComponent(code)}`);
}

/** Can this staff member change this referral? Whole-case staff, or the org that runs its service. */
async function canActOnReferral(staff: Staff, referralId: string) {
  const db = createAdminClient();
  const { data: ref } = await db
    .from('referrals')
    .select('id, report_id, need, status, service_id, priority')
    .eq('id', referralId)
    .maybeSingle<{ id: string; report_id: string; need: NeedOption | null; status: string; service_id: string | null; priority: Priority }>();
  if (!ref) return null;
  const { data: report } = await db
    .from('reports')
    .select('id, case_code, consent, case_manager_id, created_by, survivor_id, status')
    .eq('id', ref.report_id)
    .maybeSingle();
  if (!report) return null;
  const full = hasFullAccess(staff, report);
  const own = full ? true : (await orgReferralIds(staff, report.id)).includes(ref.id);
  return own ? { ref, report, full, db } : null;
}

// ---------------------------------------------------------------------------
// Referral status: accept → contacted → completed / not reached; decline
// ---------------------------------------------------------------------------
const STAFF_TRANSITIONS: Record<string, string[]> = {
  sent: ['accepted', 'declined'],
  received: ['accepted', 'declined'],
  accepted: ['contacted', 'completed', 'not_reached'],
  contacted: ['completed', 'not_reached'],
  not_reached: ['contacted', 'completed'],
  paused: [],
};

export async function setReferralStatus(referralId: string, to: string): Promise<PortalResult> {
  const staff = await getStaff();
  if (!staff) return { ok: false, error: 'auth' };
  const ctx = await canActOnReferral(staff, referralId);
  if (!ctx) return { ok: false, error: 'forbidden' };
  if (!(STAFF_TRANSITIONS[ctx.ref.status] ?? []).includes(to)) return { ok: false, error: 'invalid' };

  const { error } = await ctx.db.from('referrals').update({ status: to }).eq('id', referralId);
  if (error) return { ok: false, error: 'failed' };
  await event(ctx.db, ctx.report.id, staff.userId, 'referral_status', { need: ctx.ref.need, status: to });
  refresh(ctx.report.case_code);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Forward to another service (same need). The old referral is closed, a new one is sent.
// ---------------------------------------------------------------------------
export async function forwardReferral(referralId: string, serviceId: string): Promise<PortalResult> {
  const staff = await getStaff();
  if (!staff) return { ok: false, error: 'auth' };
  const ctx = await canActOnReferral(staff, referralId);
  if (!ctx || !ctx.ref.need) return { ok: false, error: 'forbidden' };
  if (['completed', 'closed', 'declined', 'suggested'].includes(ctx.ref.status)) return { ok: false, error: 'invalid' };

  const services = await getServices();
  const target = services.find((s) => s.id === serviceId);
  const types = NEED_SERVICE_TYPES[ctx.ref.need as keyof typeof NEED_SERVICE_TYPES] ?? [];
  if (!target || target.id === ctx.ref.service_id || !types.includes(target.category)) return { ok: false, error: 'invalid' };

  const { error } = await ctx.db.from('referrals').insert({
    report_id: ctx.report.id,
    service_id: target.id,
    need: ctx.ref.need,
    status: 'sent',
    priority: ctx.ref.priority,
    due_at: new Date(Date.now() + DUE_HOURS[ctx.ref.priority] * HOUR).toISOString(),
    added_by: 'staff',
    forwarded_from: ctx.ref.id,
    created_by: staff.userId,
  });
  if (error) return { ok: false, error: 'failed' };
  await ctx.db.from('referrals').update({ status: 'closed' }).eq('id', ctx.ref.id);
  await event(ctx.db, ctx.report.id, staff.userId, 'referral_forwarded', { need: ctx.ref.need });
  refresh(ctx.report.case_code);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Suggest a need: she decides in My cases
// ---------------------------------------------------------------------------
export async function suggestNeed(code: string, need: NeedOption): Promise<PortalResult> {
  if (!(NEED_OPTIONS as readonly string[]).includes(need)) return { ok: false, error: 'invalid' };
  const staff = await getStaff();
  if (!staff) return { ok: false, error: 'auth' };
  const report = await findReport(code);
  if (!report) return { ok: false, error: 'not_found' };
  const full = hasFullAccess(staff, report);
  if (!full && (await orgReferralIds(staff, report.id)).length === 0) return { ok: false, error: 'forbidden' };

  const db = createAdminClient();
  const { data: existing } = await db
    .from('referrals')
    .select('id')
    .eq('report_id', report.id)
    .eq('need', need)
    .not('status', 'in', '(closed,declined,completed)');
  if (existing && existing.length > 0) return { ok: true };

  const service = chooseService(need as (typeof NEED_OPTIONS)[number], await getServices(), null, false);
  // Walk-in cases with no account: there is nobody to accept, so frontline/case manager send it.
  const status = report.survivor_id ? 'suggested' : 'sent';
  const { error } = await db.from('referrals').insert({
    report_id: report.id,
    service_id: service?.id ?? null,
    need,
    status,
    priority: 'normal',
    due_at: new Date(Date.now() + DUE_HOURS.normal * HOUR).toISOString(),
    added_by: 'staff',
    created_by: staff.userId,
  });
  if (error) return { ok: false, error: 'failed' };
  await event(db, report.id, staff.userId, 'need_suggested', { need });
  refresh(report.case_code);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Case manager takes the case; notes for the own organisation
// ---------------------------------------------------------------------------
export async function takeCase(code: string): Promise<PortalResult> {
  const staff = await getStaff();
  if (!staff || staff.profile.role !== 'case_manager') return { ok: false, error: 'forbidden' };
  const report = await findReport(code);
  if (!report || !hasFullAccess(staff, report)) return { ok: false, error: 'forbidden' };
  const db = createAdminClient();
  const { data, error } = await db
    .from('reports')
    .update({ case_manager_id: staff.userId })
    .eq('id', report.id)
    .is('case_manager_id', null)
    .select('id');
  if (error) return { ok: false, error: 'failed' };
  if (!data?.length) return { ok: false, error: 'invalid' };
  await event(db, report.id, staff.userId, 'case_manager_assigned');
  refresh(report.case_code);
  return { ok: true };
}

export async function addNote(code: string, body: string): Promise<PortalResult> {
  const text = body.trim().slice(0, 4000);
  if (!text) return { ok: false, error: 'invalid' };
  const staff = await getStaff();
  if (!staff || !staff.profile.org_id) return { ok: false, error: 'forbidden' };
  const report = await findReport(code);
  if (!report) return { ok: false, error: 'not_found' };
  if (!hasFullAccess(staff, report) && (await orgReferralIds(staff, report.id)).length === 0) return { ok: false, error: 'forbidden' };
  const db = createAdminClient();
  const { error } = await db.from('case_notes').insert({ report_id: report.id, org_id: staff.profile.org_id, staff_id: staff.userId, body: text });
  if (error) return { ok: false, error: 'failed' };
  refresh(report.case_code);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Open by case code: if not allowed yet, ask her for access
// ---------------------------------------------------------------------------
export async function openByCode(code: string, need: NeedOption | null): Promise<PortalResult<{ code?: string; requested?: boolean }>> {
  const staff = await getStaff();
  if (!staff) return { ok: false, error: 'auth' };
  const clean = code.trim().toUpperCase().slice(0, 40);
  if (!clean) return { ok: false, error: 'invalid' };

  // Allowed already? The RPC answers (and logs the view when it succeeds).
  const supabase = await createClient();
  const { data } = await supabase.rpc('get_case_for_staff', { p_case_code: clean });
  if (data) return { ok: true, code: clean };

  const report = await findReport(clean);
  // Same answer whether the case exists or not, until a need is chosen.
  if (!need || !(NEED_OPTIONS as readonly string[]).includes(need)) return { ok: false, error: 'not_found' };
  if (!report || !report.survivor_id) return { ok: true, requested: true };

  const db = createAdminClient();
  const { data: open } = await db
    .from('access_requests')
    .select('id')
    .eq('report_id', report.id)
    .eq('staff_id', staff.userId)
    .eq('status', 'pending');
  if (!open?.length) {
    await db.from('access_requests').insert({ report_id: report.id, staff_id: staff.userId, need });
  }
  return { ok: true, requested: true };
}

// ---------------------------------------------------------------------------
// Walk-in intake (frontline / case manager): case code + one-time link code
// ---------------------------------------------------------------------------
const intakeSchema = z.object({
  inDanger: z.boolean(),
  isMinor: z.boolean(),
  abuseTypes: z.array(z.enum(ABUSE_TYPES)).min(1),
  when: z.enum(WHEN_OPTIONS),
  injured: z.enum(INJURED_OPTIONS),
  needs: z.array(z.enum(NEED_OPTIONS)).min(1),
  consent: z.partialRecord(z.enum(NEED_OPTIONS), z.array(z.enum(CONSENT_FIELDS))),
  description: z.string().max(5000),
  consentConfirmed: z.literal(true),
});
export type IntakeInput = z.infer<typeof intakeSchema>;

export async function createIntake(input: IntakeInput): Promise<PortalResult<{ code: string; linkCode: string }>> {
  const staff = await getStaff();
  if (!staff || !['frontline', 'case_manager', 'sysadmin'].includes(staff.profile.role)) return { ok: false, error: 'forbidden' };
  const parsed = intakeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'invalid' };
  const d = parsed.data;
  const db = createAdminClient();
  const when = occurredAt(d.when);
  const linkCode = newLinkCode();

  const { data: report, error } = await db
    .from('reports')
    .insert({
      survivor_id: null,
      created_by: staff.userId,
      case_manager_id: staff.profile.role === 'case_manager' ? staff.userId : null,
      source: 'staff',
      link_code_hash: hashLinkCode(linkCode),
      abuse_type: d.abuseTypes.includes('sexual') ? 'sexual' : d.abuseTypes[0],
      abuse_types: d.abuseTypes,
      description: d.description.trim(),
      occurred_at: when?.toISOString() ?? null,
      occurred_unknown: when === null,
      injured: d.injured,
      in_danger: d.inDanger,
      is_minor: d.isMinor,
      consent: 'want_help',
      urgency: d.inDanger || d.injured === 'yes' || d.abuseTypes.includes('sexual') ? 'high' : 'medium',
    })
    .select('id, case_code, priority, health_deadline')
    .single();
  if (error || !report) {
    console.error('[intake] report insert failed', error?.code);
    return { ok: false, error: 'failed' };
  }

  const services = await getServices();
  const priority = (report.priority ?? 'normal') as Priority;
  const draftLike = { abuseTypes: d.abuseTypes, injured: d.injured, inDanger: d.inDanger } as ReferralDraft;
  const now = Date.now();
  const referrals = d.needs.map((need) => {
    const p = needPriority(need, priority, draftLike);
    const service = chooseService(need, services, null, p === 'critical');
    const due =
      need === 'health' && report.health_deadline && p === 'critical'
        ? Math.min(new Date(report.health_deadline).getTime(), now + DUE_HOURS.critical * HOUR)
        : now + DUE_HOURS[p] * HOUR;
    return {
      report_id: report.id,
      service_id: service?.id ?? null,
      need,
      status: 'sent',
      priority: p,
      due_at: new Date(due).toISOString(),
      added_by: 'staff',
      created_by: staff.userId,
    };
  });
  const consents = d.needs.map((need) => ({ report_id: report.id, need, fields: (d.consent[need] ?? []) as ConsentField[] }));
  const [a, b] = await Promise.all([db.from('referrals').insert(referrals), db.from('consents').insert(consents)]);
  if (a.error || b.error) {
    await db.from('reports').delete().eq('id', report.id);
    return { ok: false, error: 'failed' };
  }
  await event(db, report.id, staff.userId, 'case_created', { needs: d.needs, via: 'walk_in', priority });
  refresh();
  return { ok: true, code: String(report.case_code), linkCode };
}

// ---------------------------------------------------------------------------
// Organisation admin: service details
// ---------------------------------------------------------------------------
const serviceSchema = z.object({
  hours: z.string().max(200),
  phone: z.string().max(40),
  open24h: z.boolean(),
});

export async function updateService(serviceId: string, input: z.infer<typeof serviceSchema>): Promise<PortalResult> {
  const staff = await getStaff();
  if (!staff || !['org_admin', 'sysadmin'].includes(staff.profile.role)) return { ok: false, error: 'forbidden' };
  const parsed = serviceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'invalid' };
  const db = createAdminClient();
  let q = db.from('services').update({ hours: parsed.data.hours, phone: parsed.data.phone, open_24h: parsed.data.open24h }).eq('id', serviceId);
  if (staff.profile.role === 'org_admin') q = q.eq('org_id', staff.profile.org_id ?? '00000000-0000-0000-0000-000000000000');
  const { data, error } = await q.select('id');
  if (error) return { ok: false, error: 'failed' };
  if (!data?.length) return { ok: false, error: 'forbidden' };
  revalidatePath('/portal/org');
  revalidatePath('/services', 'layout');
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Coordinator: mark a service as checked
// ---------------------------------------------------------------------------
export async function markVerified(serviceId: string): Promise<PortalResult> {
  const staff = await getStaff();
  if (!staff || !['coordinator', 'sysadmin'].includes(staff.profile.role)) return { ok: false, error: 'forbidden' };
  const { error } = await createAdminClient().from('services').update({ last_verified_at: new Date().toISOString() }).eq('id', serviceId);
  if (error) return { ok: false, error: 'failed' };
  revalidatePath('/portal/stats');
  revalidatePath('/services', 'layout');
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Demo role switcher (DEMO_MODE=true only): signs in as a seeded @safeher.test account.
// ---------------------------------------------------------------------------
export async function demoSwitch(email: string): Promise<PortalResult> {
  if (process.env.DEMO_MODE !== 'true') return { ok: false, error: 'forbidden' };
  if (!/^[a-z]+@safeher\.test$/.test(email)) return { ok: false, error: 'invalid' };
  let accounts: Record<string, { password?: string }> = {};
  try {
    accounts = JSON.parse(await fs.readFile(path.join(process.cwd(), 'supabase', '.seed-accounts.local.json'), 'utf8'));
  } catch {
    return { ok: false, error: 'not_found' };
  }
  const password = accounts[email]?.password;
  if (!password || password.startsWith('(')) return { ok: false, error: 'not_found' };
  const supabase = await createClient();
  await supabase.auth.signOut();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { ok: false, error: 'failed' };
  return { ok: true };
}
