import type { CreateReportResponse } from '@/lib/contract';
import { issueScopedToken, optionalUser, verifyScopedToken } from '@/lib/server/auth';
import { ApiError, check, clientIp, handler, json, readJson } from '@/lib/server/http';
import { toReport, type Row } from '@/lib/server/mappers';
import { HOUR, limit } from '@/lib/server/rateLimit';
import { createUniqueCaseCode, labelUrgency } from '@/lib/server/reports';
import { createReportBody } from '@/lib/server/schemas';
import { db } from '@/lib/server/supabase';

/**
 * POST /api/reports — confidential report (SPEC M1). Anonymous unless a valid app
 * token is sent; a userId in the body without a matching token is ignored. Gets a
 * unique case code and an urgency label. The report text is never logged.
 */
export const POST = handler(async (req: Request) => {
  const body = await readJson(req, createReportBody);
  limit([{ key: `reports:ip:${clientIp(req)}`, limit: 20, windowMs: HOUR }]);

  const tokenUser = optionalUser(req);
  const userId = body.userId && body.userId === tokenUser ? tokenUser : null;

  const evidencePaths = body.evidencePaths ?? [];
  if (evidencePaths.length > 0) {
    const evidenceTokens = body.evidenceTokens ?? [];
    if (evidenceTokens.length !== evidencePaths.length) {
      throw new ApiError('forbidden');
    }
    const ownerScope = tokenUser ?? 'anon';
    for (let i = 0; i < evidencePaths.length; i++) {
      const token = evidenceTokens[i];
      const ok =
        verifyScopedToken('evidence', token, `${evidencePaths[i]}|${ownerScope}`) ||
        (tokenUser !== null && verifyScopedToken('evidence', token, `${evidencePaths[i]}|anon`));
      if (!ok) throw new ApiError('forbidden');
    }
  }

  const [caseCode, urgency] = await Promise.all([
    createUniqueCaseCode(),
    labelUrgency({ abuseType: body.abuseType, description: body.description, occurredAt: body.occurredAt }),
  ]);

  const row = check(
    await db()
      .from('reports')
      .insert({
        case_code: caseCode,
        user_id: userId,
        abuse_type: body.abuseType,
        description: body.description,
        occurred_at: body.occurredAt,
        lat: body.location?.lat ?? null,
        lng: body.location?.lng ?? null,
        location_label: body.locationLabel ?? null,
        consent: body.consent,
        urgency,
        evidence_paths: evidencePaths,
      })
      .select('*')
      .single(),
  ) as Row;

  const referralToken = issueScopedToken('report', String(row.id));
  return json<CreateReportResponse>({ report: toReport(row), caseCode, referralToken }, 201);
});
