import 'server-only';
// Case message threads (docs/hackathon/00-shared-contract.md).
//   referralId null → the survivor <-> case admin thread
//   referralId set  → the case admin <-> organisation thread for that referral
// Reads and writes use the user's own Supabase session, so the case_messages RLS policies
// decide who sees what. Notifications carry only a type and the case code, never text.
import { getSession } from '@/lib/auth';
import { staffMfaRequired } from '@/lib/mfa';
import { rateLimit } from '@/lib/rate-limit';
import { isCaseAdmin } from '@/lib/roles';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { isStaffRole, type CaseMessage, type UserRole } from '@/lib/types';

type Row = Record<string, unknown>;
export const MESSAGE_MAX = 2000;

export interface ThreadLabels {
  you: string;
  caseWorker: string;
  survivor: string;
  organisation: string;
}

const DEFAULT_LABELS: ThreadLabels = {
  you: 'You',
  caseWorker: 'Case worker',
  survivor: 'Survivor',
  organisation: 'Organisation',
};

/** The caller, if allowed to use threads at all (staff need their email code). */
async function caller() {
  const session = await getSession();
  if (!session) return null;
  const role = (session.profile?.role ?? 'survivor') as UserRole;
  if (isStaffRole(role) && staffMfaRequired() && !session.twoStep) return null;
  return { userId: session.userId, role, orgId: session.profile?.org_id ?? null };
}

export async function listThread(
  reportId: string,
  referralId: string | null,
  labels: ThreadLabels = DEFAULT_LABELS,
): Promise<CaseMessage[]> {
  const me = await caller();
  if (!me) return [];
  const supabase = await createClient();
  let query = supabase
    .from('case_messages')
    .select('id, report_id, referral_id, sender_id, body, created_at, read_at')
    .eq('report_id', reportId);
  query = referralId ? query.eq('referral_id', referralId) : query.is('referral_id', null);
  const { data, error } = await query.order('created_at').limit(500);
  if (error || !data) return [];
  const rows = data as Row[];

  // Who sent what: a role or an organisation name. Staff names are never shown.
  const senderIds = [...new Set(rows.map((r) => String(r.sender_id ?? '')).filter(Boolean))];
  const who = new Map<string, { role: UserRole; org: string | null }>();
  if (senderIds.length) {
    const { data: people } = await createAdminClient()
      .from('profiles')
      .select('id, role, organizations(name)')
      .in('id', senderIds);
    for (const p of (people ?? []) as Row[]) {
      who.set(String(p.id), {
        role: p.role as UserRole,
        org: ((p.organizations as Row | null)?.name as string | undefined) ?? null,
      });
    }
  }
  const label = (senderId: string) => {
    if (senderId === me.userId) return labels.you;
    const p = who.get(senderId);
    if (!p || p.role === 'survivor') return labels.survivor;
    if (p.role === 'provider' || p.role === 'org_admin') return p.org ?? labels.organisation;
    return labels.caseWorker;
  };

  return rows.map((r) => ({
    id: String(r.id),
    reportId: String(r.report_id),
    referralId: (r.referral_id as string | null) ?? null,
    senderId: String(r.sender_id ?? ''),
    senderLabel: label(String(r.sender_id ?? '')),
    body: String(r.body ?? ''),
    createdAt: String(r.created_at),
    readAt: (r.read_at as string | null) ?? null,
    mine: r.sender_id === me.userId,
  }));
}

export type SendResult = { ok: true } | { ok: false; error: string };

export async function sendMessage(reportId: string, referralId: string | null, body: string): Promise<SendResult> {
  const me = await caller();
  if (!me) return { ok: false, error: 'auth' };
  const text = body.trim();
  if (text.length < 1 || text.length > MESSAGE_MAX) return { ok: false, error: 'invalid' };
  if (!rateLimit(`msg:${me.userId}`, 20, 60_000)) return { ok: false, error: 'rate_limited' };

  // RLS (can_use_thread) refuses threads this person may not use.
  const supabase = await createClient();
  const { error } = await supabase
    .from('case_messages')
    .insert({ report_id: reportId, referral_id: referralId, sender_id: me.userId, body: text });
  if (error) return { ok: false, error: error.code === '42501' ? 'forbidden' : 'failed' };

  await notifyOtherSide(me, reportId, referralId);
  return { ok: true };
}

/** One message_received notification per person on the other side. No text. */
async function notifyOtherSide(
  me: { userId: string; role: UserRole },
  reportId: string,
  referralId: string | null,
) {
  const db = createAdminClient();
  const { data: report } = await db
    .from('reports')
    .select('case_code, survivor_id, case_manager_id')
    .eq('id', reportId)
    .maybeSingle<{ case_code: string; survivor_id: string | null; case_manager_id: string | null }>();
  if (!report) return;

  let recipients: string[] = [];
  if (!referralId) {
    recipients = me.userId === report.survivor_id ? [report.case_manager_id ?? ''] : [report.survivor_id ?? ''];
  } else if (isCaseAdmin(me.role)) {
    const { data: ref } = await db.from('referrals').select('services(org_id)').eq('id', referralId).maybeSingle<Row>();
    const orgId = ((ref?.services as Row | null)?.org_id as string | undefined) ?? null;
    if (orgId) {
      const { data: staff } = await db.from('profiles').select('id').eq('org_id', orgId).eq('role', 'provider');
      recipients = (staff ?? []).map((s) => String(s.id));
    }
  } else {
    recipients = [report.case_manager_id ?? ''];
  }
  const rows = [...new Set(recipients)]
    .filter((id) => id && id !== me.userId)
    .map((id) => ({ recipient_id: id, type: 'message_received', report_id: reportId, case_code: report.case_code }));
  if (rows.length) await db.from('notifications').insert(rows);
}

/** Marks the other side's messages in this thread as read. */
export async function markThreadRead(reportId: string, referralId: string | null): Promise<void> {
  const me = await caller();
  if (!me) return;
  const supabase = await createClient();
  let query = supabase
    .from('case_messages')
    .update({ read_at: new Date().toISOString() })
    .eq('report_id', reportId)
    .neq('sender_id', me.userId)
    .is('read_at', null);
  query = referralId ? query.eq('referral_id', referralId) : query.is('referral_id', null);
  await query;
}
