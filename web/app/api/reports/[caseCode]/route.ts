import type { GetReportByCaseCodeResponse } from '@/lib/contract';
import { normalizeCaseCode } from '@/lib/phone';
import { optionalUser } from '@/lib/server/auth';
import { ApiError, check, clientIp, handler, json, type Ctx } from '@/lib/server/http';
import type { Row } from '@/lib/server/mappers';
import { HOUR, limit } from '@/lib/server/rateLimit';
import { db } from '@/lib/server/supabase';

/**
 * GET /api/reports/:caseCode — status only. Never returns the description, location,
 * evidence, or internal provider notes, so a code seen by someone else reveals nothing.
 * Rate-limited per IP to stop guessing codes.
 */
export const GET = handler(async (req: Request, ctx: Ctx<{ caseCode: string }>) => {
  limit([{ key: `casecheck:ip:${clientIp(req)}`, limit: 30, windowMs: HOUR }]);
  const rawCode = (await ctx.params).caseCode;
  let decodedCode = rawCode;
  try {
    decodedCode = decodeURIComponent(rawCode);
  } catch {
    throw new ApiError('not_found');
  }
  const code = normalizeCaseCode(decodedCode);
  if (!code) throw new ApiError('not_found');

  const supabase = db();
  const report = check(
    await supabase
      .from('reports')
      .select('id, case_code, user_id, abuse_type, consent, urgency, status, created_at')
      .eq('case_code', code)
      .maybeSingle(),
  ) as Row | null;
  if (!report) throw new ApiError('not_found');

  // If the report belongs to a registered survivor account, require that account's token.
  if (report.user_id && report.user_id !== optionalUser(req)) {
    throw new ApiError('not_found');
  }

  const referrals = (check(
    await supabase
      .from('referrals')
      .select('id, status, updated_at, note, added_by, services(name, category)')
      .eq('report_id', report.id)
      .neq('status', 'suggested')
      .order('updated_at', { ascending: false }),
  ) ?? []) as Row[];

  return json<GetReportByCaseCodeResponse>({
    report: {
      caseCode: String(report.case_code),
      abuseType: report.abuse_type as GetReportByCaseCodeResponse['report']['abuseType'],
      consent: report.consent as GetReportByCaseCodeResponse['report']['consent'],
      urgency: report.urgency as GetReportByCaseCodeResponse['report']['urgency'],
      status: report.status as GetReportByCaseCodeResponse['report']['status'],
      createdAt: String(report.created_at),
    },
    referrals: referrals.map((r) => {
      const svc = (Array.isArray(r.services) ? r.services[0] : r.services) as Row | null;
      const isInternalNote = r.added_by === 'provider' || r.added_by === 'triage' || r.added_by === 'staff';
      return {
        id: String(r.id),
        serviceName: String(svc?.name ?? ''),
        serviceCategory: (svc?.category ?? 'legal') as GetReportByCaseCodeResponse['referrals'][number]['serviceCategory'],
        status: r.status as GetReportByCaseCodeResponse['referrals'][number]['status'],
        updatedAt: String(r.updated_at),
        note: isInternalNote || r.note == null ? null : String(r.note),
      };
    }),
  });
});
