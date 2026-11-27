import type { CreateReferralResponse } from '@/lib/contract';
import { normalizeCaseCode } from '@/lib/phone';
import { optionalUser } from '@/lib/server/auth';
import { ApiError, check, clientIp, handler, json, readJson } from '@/lib/server/http';
import { toReferral, type Row } from '@/lib/server/mappers';
import { HOUR, limit } from '@/lib/server/rateLimit';
import { createReferralBody } from '@/lib/server/schemas';
import { db } from '@/lib/server/supabase';

/**
 * POST /api/referrals — "Request help": sends her report to one service (SPEC M3).
 * Asking for help is her consent, so a "record only" report becomes "want help".
 */
export const POST = handler(async (req: Request) => {
  const body = await readJson(req, createReferralBody);
  limit([{ key: `referrals:ip:${clientIp(req)}`, limit: 20, windowMs: HOUR }]);
  const supabase = db();

  let reportQuery = supabase.from('reports').select('id, consent, user_id');
  if (body.reportId) {
    reportQuery = reportQuery.eq('id', body.reportId);
  } else {
    // Case codes are short, so guessing them is throttled hard.
    limit([{ key: `referrals:code:ip:${clientIp(req)}`, limit: 5, windowMs: HOUR }]);
    const code = normalizeCaseCode(body.caseCode ?? '');
    if (!code) throw new ApiError('not_found');
    reportQuery = reportQuery.eq('case_code', code);
  }
  const report = check(await reportQuery.maybeSingle()) as Row | null;
  if (!report) throw new ApiError('not_found');
  // A report tied to her account can only be sent on by her (by code, without the report id).
  if (!body.reportId && report.user_id && report.user_id !== optionalUser(req)) {
    throw new ApiError('not_found');
  }

  const service = check(
    await supabase.from('services').select('id').eq('id', body.serviceId).eq('active', true).maybeSingle(),
  ) as Row | null;
  if (!service) throw new ApiError('not_found');

  if (report.consent !== 'want_help') {
    check(await supabase.from('reports').update({ consent: 'want_help' }).eq('id', report.id));
  }

  const row = check(
    await supabase
      .from('referrals')
      .upsert(
        { report_id: report.id, service_id: body.serviceId, note: body.note ?? null },
        { onConflict: 'report_id,service_id', ignoreDuplicates: false },
      )
      .select('id, report_id, service_id, status, updated_at, note')
      .single(),
  ) as Row;
  return json<CreateReferralResponse>({ referral: toReferral(row) }, 201);
});
