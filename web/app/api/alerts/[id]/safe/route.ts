import bcrypt from 'bcryptjs';
import type { AlertSafeResponse } from '@/lib/contract';
import { contactPhonesAndLanguage, ownAlert } from '@/lib/server/alerts';
import { sendSmsToAll } from '@/lib/server/afromessage';
import { requireUser } from '@/lib/server/auth';
import { ApiError, check, handler, json, readJson, type Ctx } from '@/lib/server/http';
import { toAlert, type Row } from '@/lib/server/mappers';
import { SMS } from '@/lib/server/messages';
import { MINUTE, limit } from '@/lib/server/rateLimit';
import { createUniqueCaseCode } from '@/lib/server/reports';
import { alertSafeBody } from '@/lib/server/schemas';
import { db } from '@/lib/server/supabase';

/**
 * POST /api/alerts/:id/safe — "I'm safe" with the PIN. Ends the alert (the tracking
 * page stops), tells the contacts, and turns the recordings into a draft report
 * (SPEC M4) whose case code is returned.
 */
export const POST = handler(async (req: Request, ctx: Ctx<{ id: string }>) => {
  const userId = requireUser(req);
  const { id } = await ctx.params;
  const body = await readJson(req, alertSafeBody);
  limit([{ key: `alertsafe:${id}`, limit: 5, windowMs: 10 * MINUTE }]);

  const supabase = db();
  const user = check(await supabase.from('users').select('pin_hash').eq('id', userId).maybeSingle()) as Row | null;
  if (!user || !(await bcrypt.compare(body.pin, String(user.pin_hash)))) {
    throw new ApiError('forbidden');
  }

  const alertRow = await ownAlert(userId, id);
  if (alertRow.status !== 'active') {
    // Already ended (the phone retried): answer the same way.
    return json<AlertSafeResponse>({ ok: true, alert: toAlert(alertRow) });
  }

  const updated = check(
    await supabase
      .from('alerts')
      .update({ status: 'safe', ended_at: new Date().toISOString() })
      .eq('id', id)
      .select('id, user_id, trigger, status, tracking_token, started_at, ended_at')
      .single(),
  ) as Row;

  // Draft report from the SOS recording, so a caseworker can follow up if she wants.
  let draftReportCaseCode: string | undefined;
  const recordings = (check(await supabase.from('recordings').select('id').eq('alert_id', id)) ?? []) as Row[];
  if (recordings.length > 0) {
    const caseCode = await createUniqueCaseCode();
    const report = check(
      await supabase
        .from('reports')
        .insert({
          case_code: caseCode,
          user_id: userId,
          abuse_type: null,
          description: '',
          occurred_at: alertRow.started_at,
          consent: 'record_only',
          urgency: 'high',
          source_alert_id: id,
        })
        .select('id')
        .single(),
    ) as Row;
    check(await supabase.from('recordings').update({ report_id: report.id }).eq('alert_id', id));
    draftReportCaseCode = caseCode;
  }

  // The phone usually said "I'm safe" from her SIM already; text only what it could not.
  const { phones, language } = await contactPhonesAndLanguage(userId);
  const failed = new Set(body.smsFailedPhones ?? []);
  await sendSmsToAll(body.smsFromPhone ? phones.filter((p) => failed.has(p)) : phones, SMS[language].safe);

  return json<AlertSafeResponse>({ ok: true, alert: toAlert(updated), draftReportCaseCode });
});
