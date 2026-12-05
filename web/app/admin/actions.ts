'use server';

import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getSession } from '@/lib/auth';
import { staffMfaRequired } from '@/lib/mfa';
import { isPartnerAdmin } from '@/lib/roles';
import { createAdminClient } from '@/lib/supabase/server';
import { NEEDS, type Need } from '@/lib/types';

// Server actions for the SafeHer admin pages. Each one checks the caller first and only
// then uses the service-role client. Notifications carry only a type (no names or text).

export type AdminError = 'forbidden' | 'invalid' | 'not_found' | 'exists' | 'not_verified' | 'failed';
export type AdminResult<T = object> = ({ ok: true } & T) | { ok: false; error: AdminError };

const SERVICE_TYPES = [
  'one_stop',
  'health',
  'psychosocial',
  'legal',
  'police',
  'protection',
  'shelter',
  'association',
  'livelihood',
] as const;

/** The partner admin (coordinator) or general admin (sysadmin) making this call. */
async function partnerAdmin(): Promise<{ userId: string } | null> {
  const session = await getSession();
  if (!session || !isPartnerAdmin(session.profile?.role)) return null;
  if (staffMfaRequired() && !session.twoStep) return null;
  return { userId: session.userId };
}

function refresh(orgId?: string) {
  revalidatePath('/admin', 'layout');
  if (orgId) revalidatePath(`/admin/orgs/${orgId}`, 'layout');
}

const uuid = z.string().uuid();
const needsSchema = z.array(z.enum(NEEDS as [Need, ...Need[]])).max(NEEDS.length);
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v));

const orgSchema = z.object({
  name: z.string().trim().min(2).max(160),
  type: optional(60),
  region: z.string().trim().min(2).max(80),
  phone: optional(40),
  email: z.union([z.literal(''), z.string().trim().email().max(160)]).transform((v) => (v === '' ? null : v)),
  needs: needsSchema.default([]),
});
export type OrgInput = z.input<typeof orgSchema>;

// ---------------------------------------------------------------------------
// Organisations
// ---------------------------------------------------------------------------
export async function createOrganisation(input: OrgInput): Promise<AdminResult<{ id: string }>> {
  if (!(await partnerAdmin())) return { ok: false, error: 'forbidden' };
  const parsed = orgSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'invalid' };
  const { data, error } = await createAdminClient()
    .from('organizations')
    .insert({ ...parsed.data, status: 'pending' })
    .select('id')
    .single();
  if (error || !data) return { ok: false, error: 'failed' };
  refresh();
  return { ok: true, id: String(data.id) };
}

export async function updateOrganisation(id: string, input: OrgInput): Promise<AdminResult> {
  if (!(await partnerAdmin())) return { ok: false, error: 'forbidden' };
  const parsed = orgSchema.safeParse(input);
  if (!uuid.safeParse(id).success || !parsed.success) return { ok: false, error: 'invalid' };
  const { data, error } = await createAdminClient().from('organizations').update(parsed.data).eq('id', id).select('id');
  if (error) return { ok: false, error: 'failed' };
  if (!data?.length) return { ok: false, error: 'not_found' };
  refresh(id);
  revalidatePath('/services', 'layout');
  return { ok: true };
}

/** Verify (also re-verifies a suspended one) or suspend. verified_by/at are the audit trail. */
export async function setOrganisationStatus(id: string, status: 'verified' | 'suspended'): Promise<AdminResult> {
  const admin = await partnerAdmin();
  if (!admin) return { ok: false, error: 'forbidden' };
  if (!uuid.safeParse(id).success || !['verified', 'suspended'].includes(status)) return { ok: false, error: 'invalid' };
  const db = createAdminClient();
  const update =
    status === 'verified'
      ? { status, verified_by: admin.userId, verified_at: new Date().toISOString() }
      : { status };
  const { data, error } = await db.from('organizations').update(update).eq('id', id).select('id');
  if (error) return { ok: false, error: 'failed' };
  if (!data?.length) return { ok: false, error: 'not_found' };

  if (status === 'verified') {
    const { data: staff } = await db.from('profiles').select('id').eq('org_id', id).eq('role', 'provider');
    if (staff?.length) {
      await db.from('notifications').insert(staff.map((s) => ({ recipient_id: s.id, type: 'org_verified' })));
    }
  }
  refresh(id);
  revalidatePath('/services', 'layout');
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Staff accounts
// ---------------------------------------------------------------------------
const staffSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(160),
  serviceType: z.enum(SERVICE_TYPES),
});
export type StaffInput = z.input<typeof staffSchema>;

/**
 * Creates a confirmed login for a verified organisation and returns its password once.
 * The password is never stored or logged here.
 */
export async function addStaff(orgId: string, input: StaffInput): Promise<AdminResult<{ password: string }>> {
  if (!(await partnerAdmin())) return { ok: false, error: 'forbidden' };
  const parsed = staffSchema.safeParse(input);
  if (!uuid.safeParse(orgId).success || !parsed.success) return { ok: false, error: 'invalid' };
  const db = createAdminClient();

  const { data: org } = await db.from('organizations').select('status').eq('id', orgId).maybeSingle();
  if (!org) return { ok: false, error: 'not_found' };
  if (org.status !== 'verified') return { ok: false, error: 'not_verified' };

  const password = randomBytes(12).toString('base64url');
  const { data, error } = await db.auth.admin.createUser({
    email: parsed.data.email,
    password,
    email_confirm: true,
    user_metadata: { full_name: parsed.data.fullName },
  });
  if (error || !data.user) {
    const exists = /already|registered|exists/i.test(error?.message ?? '');
    return { ok: false, error: exists ? 'exists' : 'failed' };
  }

  const { error: pErr } = await db.from('profiles').upsert({
    id: data.user.id,
    full_name: parsed.data.fullName,
    role: 'provider',
    org_id: orgId,
    service_type: parsed.data.serviceType,
  });
  if (pErr) {
    // Don't leave a login without a staff profile behind.
    await db.auth.admin.deleteUser(data.user.id);
    return { ok: false, error: 'failed' };
  }
  refresh(orgId);
  return { ok: true, password };
}

/** Simple offboarding: the person keeps a survivor account but loses all staff access. */
export async function removeStaff(orgId: string, userId: string): Promise<AdminResult> {
  if (!(await partnerAdmin())) return { ok: false, error: 'forbidden' };
  if (!uuid.safeParse(orgId).success || !uuid.safeParse(userId).success) return { ok: false, error: 'invalid' };
  const db = createAdminClient();
  const { data, error } = await db
    .from('profiles')
    .update({ org_id: null, role: 'survivor', service_type: null })
    .eq('id', userId)
    .eq('org_id', orgId)
    .eq('role', 'provider')
    .select('id');
  if (error) return { ok: false, error: 'failed' };
  if (!data?.length) return { ok: false, error: 'not_found' };
  // The mobile app's staff list too, if this person was on it.
  await db.from('staff').delete().eq('id', userId);
  refresh(orgId);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Service review
// ---------------------------------------------------------------------------
export async function reviewService(
  serviceId: string,
  decision: 'approved' | 'rejected',
  note?: string,
): Promise<AdminResult> {
  const admin = await partnerAdmin();
  if (!admin) return { ok: false, error: 'forbidden' };
  if (!uuid.safeParse(serviceId).success || !['approved', 'rejected'].includes(decision)) {
    return { ok: false, error: 'invalid' };
  }
  const reviewNote = note?.trim().slice(0, 500) ?? '';
  if (decision === 'rejected' && reviewNote.length < 3) return { ok: false, error: 'invalid' };

  const db = createAdminClient();
  const update =
    decision === 'approved'
      ? { review_status: 'approved', reviewed_by: admin.userId, active: true, review_note: null }
      : { review_status: 'rejected', reviewed_by: admin.userId, active: false, review_note: reviewNote };
  const { data, error } = await db
    .from('services')
    .update(update)
    .eq('id', serviceId)
    .eq('review_status', 'proposed')
    .select('proposed_by');
  if (error) return { ok: false, error: 'failed' };
  if (!data?.length) return { ok: false, error: 'not_found' };

  const proposer = data[0].proposed_by as string | null;
  if (proposer) await db.from('notifications').insert({ recipient_id: proposer, type: 'service_reviewed' });
  refresh();
  revalidatePath('/services', 'layout');
  return { ok: true };
}

/** "Checked today": the service's details were confirmed by phone or visit. */
export async function markServiceVerified(serviceId: string): Promise<AdminResult> {
  if (!(await partnerAdmin())) return { ok: false, error: 'forbidden' };
  if (!uuid.safeParse(serviceId).success) return { ok: false, error: 'invalid' };
  const { error } = await createAdminClient()
    .from('services')
    .update({ last_verified_at: new Date().toISOString() })
    .eq('id', serviceId);
  if (error) return { ok: false, error: 'failed' };
  revalidatePath('/admin/stats');
  revalidatePath('/services', 'layout');
  return { ok: true };
}
