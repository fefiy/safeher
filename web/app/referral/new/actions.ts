'use server';

import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/auth';
import { DUE_HOURS, HOUR, chooseService, needPriority } from '@/lib/case-plan';
import {
  occurredAt,
  referralDraftSchema,
  type ReferralDraft,
} from '@/lib/referral';
import { getServices } from '@/lib/services';
import { createUniqueCaseCode } from '@/lib/server/reports';
import { createAdminClient } from '@/lib/supabase/server';
import type { Priority } from '@/lib/types';

export type SubmitResult = { ok: true; code: string } | { ok: false; error: 'auth' | 'invalid' | 'failed' };

export async function submitReferral(input: ReferralDraft): Promise<SubmitResult> {
  const session = await getSession();
  if (!session || (session.profile && session.profile.role !== 'survivor')) return { ok: false, error: 'auth' };

  const parsed = referralDraftSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'invalid' };
  const draft = parsed.data;
  const userId = session.userId;
  const db = createAdminClient();

  if (!session.profile) {
    await db.from('profiles').upsert({ id: userId }, { onConflict: 'id', ignoreDuplicates: true });
  }

  const when = occurredAt(draft.when);
  // The mobile column holds one type; sexual violence wins because it drives triage.
  const mainType = draft.abuseTypes.includes('sexual') ? 'sexual' : draft.abuseTypes[0];
  const caseCode = await createUniqueCaseCode();

  const { data: report, error: reportError } = await db
    .from('reports')
    .insert({
      case_code: caseCode,
      survivor_id: userId,
      created_by: userId,
      source: 'self',
      abuse_type: mainType,
      abuse_types: draft.abuseTypes,
      description: draft.description.trim(),
      occurred_at: when?.toISOString() ?? null,
      occurred_unknown: when === null,
      injured: draft.injured,
      in_danger: draft.inDanger,
      consent: 'want_help',
      urgency: draft.inDanger || draft.injured === 'yes' || draft.abuseTypes.includes('sexual') ? 'high' : 'medium',
    })
    .select('id, case_code, priority, health_deadline')
    .single();

  if (reportError || !report) {
    console.error('[referral] report insert failed', reportError?.code);
    return { ok: false, error: 'failed' };
  }

  const priority = (report.priority ?? 'normal') as Priority;
  const services = await getServices();
  const now = Date.now();

  const referrals = draft.needs.map((need) => {
    const p = needPriority(need, priority, draft);
    const service = chooseService(need, services, draft.serviceId, p === 'critical');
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
      added_by: 'survivor',
      created_by: userId,
    };
  });

  const consents = draft.needs.map((need) => ({
    report_id: report.id,
    need,
    fields: draft.consent[need] ?? [],
  }));

  const [refRes, conRes] = await Promise.all([
    db.from('referrals').insert(referrals),
    db.from('consents').insert(consents),
  ]);

  if (refRes.error || conRes.error) {
    console.error('[referral] plan insert failed', refRes.error?.code, conRes.error?.code);
    // "Nothing was saved": remove the half-made case (referrals/consents cascade).
    await db.from('reports').delete().eq('id', report.id);
    return { ok: false, error: 'failed' };
  }

  // Timeline entry without any story text.
  await db.from('case_events').insert({
    report_id: report.id,
    actor_id: userId,
    actor_kind: 'survivor',
    type: 'case_created',
    data: { needs: draft.needs, via: draft.viaVoice ? 'voice' : 'steps', priority },
  });

  await db.from('profiles').update({ safe_contact: draft.safeContact }).eq('id', userId);

  revalidatePath('/my-cases');
  return { ok: true, code: report.case_code as string };
}
