import type { CreateReportResponse } from '@/lib/contract';
import { optionalUser } from '@/lib/server/auth';
import { check, clientIp, handler, json, readJson } from '@/lib/server/http';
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
        evidence_paths: body.evidencePaths ?? [],
      })
      .select('*')
      .single(),
  ) as Row;

  return json<CreateReportResponse>({ report: toReport(row), caseCode }, 201);
});
