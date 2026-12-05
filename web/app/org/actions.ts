'use server';

// Team C: what organisation staff can do. Every action checks first that the referral was
// sent to a service of their own organisation. Writes use the service key after that check.
// Case events and notifications carry no story or message text.
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { DUE_HOURS, HOUR } from '@/lib/case-plan';
import { sendMessage } from '@/lib/messages';
import { getOrgStaff, onwardOptions, ownReferral } from '@/lib/org';
import { NEED_OPTIONS, NEED_SERVICE_TYPES } from '@/lib/referral';
import { createAdminClient } from '@/lib/supabase/server';
import type { Priority, ServiceType } from '@/lib/types';

export type OrgResult = { ok: true } | { ok: false; error: 'auth' | 'forbidden' | 'invalid' | 'failed' | 'reason' };

type Db = ReturnType<typeof createAdminClient>;

async function event(db: Db, reportId: string, staffId: string, type: string, data: Record<string, unknown> = {}) {
  await db.from('case_events').insert({ report_id: reportId, actor_id: staffId, actor_kind: 'staff', type, data });
}

function refresh(referralId?: string, code?: string) {
  revalidatePath('/org');
  if (referralId) revalidatePath(`/org/referrals/${referralId}`);
  revalidatePath('/portal');
  if (code) revalidatePath(`/portal/cases/${encodeURIComponent(code)}`);
}

/** The assigned case admin, or every case admin when nobody has taken the case yet. */
async function caseAdmins(db: Db, reportId: string): Promise<{ ids: string[]; code: string }> {
  const { data: r } = await db.from('reports').select('case_code, case_manager_id').eq('id', reportId).maybeSingle<{ case_code: string; case_manager_id: string | null }>();
  if (!r) return { ids: [], code: '' };
  if (r.case_manager_id) return { ids: [r.case_manager_id], code: r.case_code };
  const { data } = await db.from('profiles').select('id').eq('role', 'case_manager');
  return { ids: (data ?? []).map((p) => String(p.id)), code: r.case_code };
}

// ---------------------------------------------------------------------------
// Status: sent → accepted → contacted → completed, or declined (with a reason)
// ---------------------------------------------------------------------------
const TRANSITIONS: Record<string, string[]> = {
  sent: ['accepted', 'declined'],
  received: ['accepted', 'declined'],
  accepted: ['contacted', 'completed', 'not_reached', 'declined'],
  contacted: ['completed', 'not_reached'],
  not_reached: ['contacted', 'completed'],
};

export async function setOrgReferralStatus(referralId: string, to: string, reason = ''): Promise<OrgResult> {
  const staff = await getOrgStaff();
  if (!staff) return { ok: false, error: 'auth' };
  const ref = await ownReferral(staff, referralId);
  if (!ref) return { ok: false, error: 'forbidden' };
  if (!(TRANSITIONS[ref.status] ?? []).includes(to)) return { ok: false, error: 'invalid' };
  const why = reason.trim().slice(0, 500);
  if (to === 'declined' && why.length < 3) return { ok: false, error: 'reason' };

  const db = createAdminClient();
  // Only from the status we checked, so two people pressing at once can't skip a step.
  const { data, error } = await db.from('referrals').update({ status: to }).eq('id', ref.id).eq('status', ref.status).select('id');
  if (error) return { ok: false, error: 'failed' };
  if (!data?.length) return { ok: false, error: 'invalid' };
  // The referrals trigger notifies the case admin and her (referral_updated); no text in either.
  await event(db, ref.reportId, staff.userId, 'referral_status', { need: ref.need, status: to });
  // The reason goes to the case admin in this referral's own thread, never to her.
  if (to === 'declined') await sendMessage(ref.reportId, ref.id, why);
  refresh(ref.id, ref.code);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Onward referral (C4)
// ---------------------------------------------------------------------------
const onwardSchema = z.object({
  need: z.enum(NEED_OPTIONS),
  serviceId: z.string().uuid(),
  reason: z.string().trim().min(3).max(500),
  urgent: z.boolean(),
});

export async function referOnward(referralId: string, input: z.input<typeof onwardSchema>): Promise<OrgResult> {
  const parsed = onwardSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.some((i) => i.path[0] === 'reason') ? 'reason' : 'invalid' };
  const d = parsed.data;
  const staff = await getOrgStaff();
  if (!staff) return { ok: false, error: 'auth' };
  const ref = await ownReferral(staff, referralId);
  if (!ref) return { ok: false, error: 'forbidden' };
  if (['completed', 'declined', 'closed'].includes(ref.status)) return { ok: false, error: 'invalid' };
  const options = (await onwardOptions(ref.serviceId))[d.need] ?? [];
  if (!options.some((o) => o.id === d.serviceId)) return { ok: false, error: 'invalid' };

  const db = createAdminClient();
  const priority: Priority = d.urgent ? 'critical' : ref.priority === 'critical' ? 'high' : ref.priority;
  // Not urgent: a request the case admin approves (and checks consent for) first.
  // Urgent: sent at once; the new organisation sees only need and priority until she consents.
  const row = {
    report_id: ref.reportId,
    service_id: d.serviceId,
    need: d.need,
    status: d.urgent ? 'sent' : 'suggested',
    priority,
    urgent: d.urgent,
    due_at: d.urgent ? new Date(Date.now() + DUE_HOURS.critical * HOUR).toISOString() : null,
    added_by: 'provider',
    forwarded_from: ref.id,
    created_by: staff.userId,
  };
  let { error } = await db.from('referrals').insert({ ...row, note: d.reason });
  // Database without the step-5 `note` column yet: the reason still reaches the thread below.
  if (error && (error.code === 'PGRST204' || error.code === '42703')) {
    ({ error } = await db.from('referrals').insert(row));
  }
  if (error) return { ok: false, error: 'failed' };

  // The referrals trigger already tells the target organisation (urgent → referral_received,
  // urgent). The case admin also gets onward_requested, red when urgent.
  const admins = await caseAdmins(db, ref.reportId);
  const rows = admins.ids.map((id) => ({ recipient_id: id, type: 'onward_requested', report_id: ref.reportId, case_code: admins.code, urgent: d.urgent }));
  if (rows.length) await db.from('notifications').insert(rows);
  await event(db, ref.reportId, staff.userId, d.urgent ? 'urgent_onward' : 'onward_requested', { need: d.need });
  // The reason, for the case admin, in this referral's thread (she never sees it).
  await sendMessage(ref.reportId, ref.id, d.reason);
  refresh(ref.id, admins.code);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Propose or edit a service (C5)
// ---------------------------------------------------------------------------
const CATEGORIES = [...new Set(Object.values(NEED_SERVICE_TYPES).flat())] as [ServiceType, ...ServiceType[]];
// Addis Ababa, used when no location is given; the partner admin can correct it before approving.
const ADDIS = { lat: 9.0108, lng: 38.7613 };

const serviceSchema = z.object({
  name: z.string().trim().min(3).max(120),
  category: z.enum(CATEGORIES),
  description: z.string().trim().max(600).default(''),
  address: z.string().trim().min(3).max(200),
  phone: z.string().trim().max(40).regex(/^[+\d\s()-]*$/).default(''),
  hours: z.string().trim().max(120).default(''),
  open24h: z.boolean(),
  lat: z.number().min(3).max(15).nullable(),
  lng: z.number().min(33).max(48).nullable(),
});
export type ServiceInput = z.input<typeof serviceSchema>;

function serviceRow(d: z.infer<typeof serviceSchema>) {
  const located = d.lat !== null && d.lng !== null;
  return {
    name: d.name,
    category: d.category,
    description: d.description || null,
    address: d.address,
    phone: d.phone,
    hours: d.open24h ? d.hours || '24 hours' : d.hours,
    open_24h: d.open24h,
    lat: located ? d.lat : ADDIS.lat,
    lng: located ? d.lng : ADDIS.lng,
  };
}

export async function proposeService(input: ServiceInput): Promise<OrgResult> {
  const parsed = serviceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'invalid' };
  const staff = await getOrgStaff();
  if (!staff) return { ok: false, error: 'auth' };
  const { error } = await createAdminClient()
    .from('services')
    .insert({ ...serviceRow(parsed.data), org_id: staff.profile.org_id, review_status: 'proposed', active: false, proposed_by: staff.userId });
  if (error) return { ok: false, error: 'failed' };
  revalidatePath('/org/services');
  revalidatePath('/admin/services');
  return { ok: true };
}

/** Any edit goes back to the partner admin: the service leaves the directory until approved again. */
export async function editService(serviceId: string, input: ServiceInput): Promise<OrgResult> {
  const parsed = serviceSchema.safeParse(input);
  if (!parsed.success || !/^[0-9a-f-]{36}$/i.test(serviceId)) return { ok: false, error: 'invalid' };
  const staff = await getOrgStaff();
  if (!staff) return { ok: false, error: 'auth' };
  // No location given when editing: keep the one it has.
  const { lat, lng, ...rest } = serviceRow(parsed.data);
  const located = parsed.data.lat !== null && parsed.data.lng !== null;
  const { data, error } = await createAdminClient()
    .from('services')
    .update({ ...rest, ...(located ? { lat, lng } : {}), review_status: 'proposed', active: false, proposed_by: staff.userId, review_note: null })
    .eq('id', serviceId)
    .eq('org_id', staff.profile.org_id!)
    .select('id');
  if (error) return { ok: false, error: 'failed' };
  if (!data?.length) return { ok: false, error: 'forbidden' };
  revalidatePath('/org/services');
  revalidatePath('/admin/services');
  revalidatePath('/services');
  return { ok: true };
}

