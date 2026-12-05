'use server';

import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/auth';
import { DUE_HOURS, HOUR, chooseService } from '@/lib/case-plan';
import { hashLinkCode } from '@/lib/link-code';
import { ownReportId } from '@/lib/my-cases';
import { CONSENT_FIELDS, DEFAULT_CONSENT, NEED_OPTIONS, type ConsentField, type NeedOption } from '@/lib/referral';
import { getServices } from '@/lib/services';
import { createAdminClient } from '@/lib/supabase/server';
import { isStaffRole } from '@/lib/types';

export type ActionResult = { ok: true; code?: string } | { ok: false; error: 'auth' | 'not_found' | 'invalid' | 'failed' };

type Db = ReturnType<typeof createAdminClient>;

/** Every action: logged-in survivor + the case is hers. */
async function own(code: string) {
  const session = await getSession();
  if (!session || isStaffRole(session.profile?.role)) return { ok: false as const, error: 'auth' as const };
  const report = await ownReportId(session.userId, code);
  if (!report) return { ok: false as const, error: 'not_found' as const };
  return { ok: true as const, userId: session.userId, report, db: createAdminClient(), startedAt: new Date().toISOString() };
}

async function finish(db: Db, userId: string, reportId: string, code: string, startedAt: string, type: string, data: Record<string, unknown> = {}) {
  await db.from('case_events').insert({ report_id: reportId, actor_id: userId, actor_kind: 'survivor', type, data });
  // Writes run with the service key, so the notification triggers can't tell it was her:
  // remove the "your case was updated" notices her own change just created for her.
  await db.from('notifications').delete().eq('recipient_id', userId).eq('report_id', reportId).gte('created_at', startedAt);
  revalidatePath(`/my-cases/${encodeURIComponent(code)}`);
  revalidatePath('/my-cases');
}

const ACTIVE_STATUSES = ['suggested', 'sent', 'accepted', 'contacted', 'paused', 'received', 'supported', 'not_reached'];

// ---------------------------------------------------------------------------
// Plan: turn a need on now / later / off, accept or decline a suggestion
// ---------------------------------------------------------------------------
export type NeedAction = 'later' | 'now' | 'off' | 'accept' | 'decline';
const TRANSITIONS: Record<NeedAction, { from: string[]; to: string; event: string }> = {
  later: { from: ['sent', 'accepted', 'contacted', 'received', 'not_reached'], to: 'paused', event: 'need_paused' },
  now: { from: ['paused'], to: 'sent', event: 'need_resumed' },
  off: { from: ['sent', 'accepted', 'contacted', 'paused', 'received', 'not_reached', 'supported'], to: 'closed', event: 'need_stopped' },
  accept: { from: ['suggested'], to: 'sent', event: 'suggestion_accepted' },
  decline: { from: ['suggested'], to: 'closed', event: 'suggestion_declined' },
};

export async function changeNeed(code: string, referralId: string, action: NeedAction): Promise<ActionResult> {
  const ctx = await own(code);
  if (!ctx.ok) return { ok: false, error: ctx.error };
  const rule = TRANSITIONS[action];
  if (!rule) return { ok: false, error: 'invalid' };

  const { data: ref } = await ctx.db
    .from('referrals')
    .select('id, need, status, service_id, priority')
    .eq('id', referralId)
    .eq('report_id', ctx.report.id)
    .maybeSingle<{ id: string; need: NeedOption | null; status: string; service_id: string | null; priority: string }>();
  if (!ref) return { ok: false, error: 'not_found' };
  if (!rule.from.includes(ref.status)) return { ok: false, error: 'invalid' };

  const patch: Record<string, unknown> = { status: rule.to };
  if (rule.to === 'sent') {
    const p = (ref.priority ?? 'normal') as keyof typeof DUE_HOURS;
    patch.due_at = new Date(Date.now() + DUE_HOURS[p] * HOUR).toISOString();
    if (!ref.service_id && ref.need) {
      const service = chooseService(ref.need, await getServices(), null, p === 'critical');
      if (service) patch.service_id = service.id;
    }
  }
  const { error } = await ctx.db.from('referrals').update(patch).eq('id', ref.id);
  if (error) return { ok: false, error: 'failed' };

  // Accepting a suggestion = she agrees to share the usual parts with that service.
  if (action === 'accept' && ref.need) await ensureConsent(ctx.db, ctx.report.id, ref.need);

  await finish(ctx.db, ctx.userId, ctx.report.id, ctx.report.caseCode, ctx.startedAt, rule.event, { need: ref.need });
  return { ok: true };
}

async function ensureConsent(db: Db, reportId: string, need: NeedOption) {
  const { data } = await db.from('consents').select('id').eq('report_id', reportId).eq('need', need).is('revoked_at', null).limit(1);
  if (!data || data.length === 0) {
    await db.from('consents').insert({ report_id: reportId, need, fields: DEFAULT_CONSENT[need as keyof typeof DEFAULT_CONSENT] ?? ['name'] });
  }
}

// ---------------------------------------------------------------------------
// Add a need to an existing case
// ---------------------------------------------------------------------------
export async function addNeed(code: string, need: NeedOption): Promise<ActionResult> {
  if (!NEED_OPTIONS.includes(need as (typeof NEED_OPTIONS)[number])) return { ok: false, error: 'invalid' };
  const ctx = await own(code);
  if (!ctx.ok) return { ok: false, error: ctx.error };
  if (ctx.report.status === 'closed') return { ok: false, error: 'invalid' };

  const { data: existing } = await ctx.db
    .from('referrals')
    .select('id, status')
    .eq('report_id', ctx.report.id)
    .eq('need', need)
    .in('status', ACTIVE_STATUSES);
  if (existing && existing.length > 0) return { ok: true }; // already in her plan

  const service = chooseService(need as (typeof NEED_OPTIONS)[number], await getServices(), null, false);
  const { error } = await ctx.db.from('referrals').insert({
    report_id: ctx.report.id,
    service_id: service?.id ?? null,
    need,
    status: 'sent',
    priority: 'normal',
    due_at: new Date(Date.now() + DUE_HOURS.normal * HOUR).toISOString(),
    added_by: 'survivor',
    created_by: ctx.userId,
  });
  if (error) return { ok: false, error: 'failed' };
  await ensureConsent(ctx.db, ctx.report.id, need);
  await finish(ctx.db, ctx.userId, ctx.report.id, ctx.report.caseCode, ctx.startedAt, 'need_added', { need });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Consent: change or withdraw what a service may see (history is kept)
// ---------------------------------------------------------------------------
export async function saveConsent(code: string, need: NeedOption, fields: ConsentField[]): Promise<ActionResult> {
  const clean = Array.from(new Set(fields.filter((f) => (CONSENT_FIELDS as readonly string[]).includes(f))));
  const ctx = await own(code);
  if (!ctx.ok) return { ok: false, error: ctx.error };

  const now = new Date().toISOString();
  const { error: revokeError } = await ctx.db
    .from('consents')
    .update({ revoked_at: now })
    .eq('report_id', ctx.report.id)
    .eq('need', need)
    .is('revoked_at', null);
  if (revokeError) return { ok: false, error: 'failed' };
  const { error } = await ctx.db.from('consents').insert({ report_id: ctx.report.id, need, fields: clean });
  if (error) return { ok: false, error: 'failed' };

  await finish(ctx.db, ctx.userId, ctx.report.id, ctx.report.caseCode, ctx.startedAt, clean.length ? 'consent_changed' : 'consent_withdrawn', {
    need,
    fields: clean,
  });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Access requests from staff
// ---------------------------------------------------------------------------
export async function decideAccess(code: string, requestId: string, approve: boolean): Promise<ActionResult> {
  const ctx = await own(code);
  if (!ctx.ok) return { ok: false, error: ctx.error };
  const { data, error } = await ctx.db
    .from('access_requests')
    .update({ status: approve ? 'approved' : 'denied', decided_at: new Date().toISOString() })
    .eq('id', requestId)
    .eq('report_id', ctx.report.id)
    .eq('status', 'pending')
    .select('need');
  if (error) return { ok: false, error: 'failed' };
  if (!data || data.length === 0) return { ok: false, error: 'not_found' };
  await finish(ctx.db, ctx.userId, ctx.report.id, ctx.report.caseCode, ctx.startedAt, approve ? 'access_approved' : 'access_denied', {
    need: data[0].need,
  });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Close / reopen
// ---------------------------------------------------------------------------
export async function setCaseClosed(code: string, closed: boolean): Promise<ActionResult> {
  const ctx = await own(code);
  if (!ctx.ok) return { ok: false, error: ctx.error };
  const { error } = await ctx.db.from('reports').update({ status: closed ? 'closed' : 'received' }).eq('id', ctx.report.id);
  if (error) return { ok: false, error: 'failed' };
  await finish(ctx.db, ctx.userId, ctx.report.id, ctx.report.caseCode, ctx.startedAt, closed ? 'case_closed' : 'case_reopened');
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Delete one of her voice recordings (file + text)
// ---------------------------------------------------------------------------
export async function deleteVoiceNote(code: string, noteId: string): Promise<ActionResult> {
  const ctx = await own(code);
  if (!ctx.ok) return { ok: false, error: ctx.error };
  const { data: note } = await ctx.db
    .from('voice_notes')
    .select('id, storage_path')
    .eq('id', noteId)
    .eq('report_id', ctx.report.id)
    .maybeSingle<{ id: string; storage_path: string }>();
  if (!note) return { ok: false, error: 'not_found' };
  const { error: fileError } = await ctx.db.storage.from('voice-notes').remove([note.storage_path]);
  if (fileError) return { ok: false, error: 'failed' };
  await ctx.db.from('voice_notes').delete().eq('id', note.id);
  await finish(ctx.db, ctx.userId, ctx.report.id, ctx.report.caseCode, ctx.startedAt, 'voice_note_deleted');
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Link a walk-in case that staff created for her (case code + link code)
// ---------------------------------------------------------------------------
export async function linkCase(caseCode: string, linkCode: string): Promise<ActionResult> {
  const session = await getSession();
  if (!session || isStaffRole(session.profile?.role)) return { ok: false, error: 'auth' };
  const code = caseCode.trim().toUpperCase().slice(0, 40);
  if (!code || linkCode.replace(/[^A-Za-z0-9]/g, '').length < 6) return { ok: false, error: 'invalid' };

  const db = createAdminClient();
  // One generic answer for "no such case", "already linked" and "wrong link code".
  const { data, error } = await db
    .from('reports')
    .update({ survivor_id: session.userId, link_code_hash: null })
    .eq('case_code', code)
    .is('survivor_id', null)
    .eq('link_code_hash', hashLinkCode(linkCode))
    .select('id, case_code');
  if (error) return { ok: false, error: 'failed' };
  if (!data || data.length === 0) return { ok: false, error: 'not_found' };

  await db.from('case_events').insert({ report_id: data[0].id, actor_id: session.userId, actor_kind: 'survivor', type: 'case_linked', data: {} });
  revalidatePath('/my-cases');
  return { ok: true, code: String(data[0].case_code) };
}
