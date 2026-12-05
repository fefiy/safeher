import type { CreateReferralResponse } from '@/lib/contract';
import { normalizeCaseCode } from '@/lib/phone';
import { optionalUser, verifyScopedToken } from '@/lib/server/auth';
import { ApiError, check, clientIp, handler, json, readJson } from '@/lib/server/http';
import { toReferral, type Row } from '@/lib/server/mappers';
import { HOUR, limit } from '@/lib/server/rateLimit';
import { createReferralBody } from '@/lib/server/schemas';
import { db } from '@/lib/server/supabase';

/**
 * POST /api/referrals — "Request help": sends her report to one approved service (SPEC M3).
 * Asking for help with proof of report ownership turns a "record only" report into "want help".
 */
export const POST = handler(async (req: Request) => {
  const body = await readJson(req, createReferralBody);
  limit([{ key: `referrals:ip:${clientIp(req)}`, limit: 20, windowMs: HOUR }]);
  const supabase = db();
  const user = optionalUser(req);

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

  const hasReportToken = Boolean(
    body.reportToken && verifyScopedToken('report', body.reportToken, String(report.id)),
  );
  const isAccountOwner = Boolean(report.user_id && user && report.user_id === user);

  // Reports linked to an account may only be referred by that authenticated account.
  if (report.user_id && !isAccountOwner) {
    throw new ApiError('not_found');
  }
  // Anonymous reportId referrals require the HMAC referralToken returned at creation time.
  if (!report.user_id && body.reportId && !hasReportToken) {
    throw new ApiError('forbidden');
  }
  // Never allow unauthenticated caseCode guessing to flip a record_only report to want_help.
  if (report.consent !== 'want_help' && !isAccountOwner && !hasReportToken) {
    throw new ApiError('forbidden');
  }

  const service = check(
    await supabase
      .from('services')
      .select('id, org_id, review_status')
      .eq('id', body.serviceId)
      .eq('active', true)
      .maybeSingle(),
  ) as Row | null;
  if (!service) throw new ApiError('not_found');
  if (service.review_status && service.review_status !== 'approved') throw new ApiError('not_found');
  if (service.org_id) {
    const org = check(
      await supabase.from('organizations').select('status').eq('id', service.org_id).maybeSingle(),
    ) as Row | null;
    if (org?.status && org.status !== 'verified') throw new ApiError('not_found');
  }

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
