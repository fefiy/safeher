import type { AnswerLegalQuestionResponse, GetLegalQuestionResponse } from '@/lib/contract';
import { normalizeQuestionCode } from '@/lib/phone';
import { requireStaff } from '@/lib/server/auth';
import { ApiError, check, clientIp, handler, json, readJson, type Ctx } from '@/lib/server/http';
import { toLegalQuestion, type Row } from '@/lib/server/mappers';
import { HOUR, limit } from '@/lib/server/rateLimit';
import { QUESTION_COLUMNS } from '@/lib/server/rights';
import { answerLegalQuestionBody } from '@/lib/server/schemas';
import { db } from '@/lib/server/supabase';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/rights/questions/:code — she reads the status and the lawyer's answer
 * with her Q-code. Rate-limited per IP so codes can't be guessed in bulk. Never
 * says which lawyer answered.
 */
export const GET = handler(async (req: Request, ctx: Ctx<{ key: string }>) => {
  limit([{ key: `lqcheck:ip:${clientIp(req)}`, limit: 30, windowMs: HOUR }]);
  const raw = (await ctx.params).key;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    throw new ApiError('not_found');
  }
  const code = normalizeQuestionCode(decoded);
  if (!code) throw new ApiError('not_found');

  const row = check(
    await db().from('legal_questions').select(QUESTION_COLUMNS).eq('code', code).maybeSingle(),
  ) as Row | null;
  if (!row) throw new ApiError('not_found');
  return json<GetLegalQuestionResponse>({ question: { ...toLegalQuestion(row), answeredBy: null } });
});

/** PATCH /api/rights/questions/:id — a lawyer answers (or refers) a question. */
export const PATCH = handler(async (req: Request, ctx: Ctx<{ key: string }>) => {
  const staff = await requireStaff(req);
  if (staff.role !== 'lawyer' && staff.profileRole !== 'sysadmin') throw new ApiError('forbidden');
  const { key: id } = await ctx.params;
  if (!UUID.test(id)) throw new ApiError('not_found');
  const body = await readJson(req, answerLegalQuestionBody);

  const row = check(
    await db()
      .from('legal_questions')
      .update({
        lawyer_answer: body.lawyerAnswer,
        status: body.status ?? 'answered',
        answered_by_profile: staff.id,
        answered_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select(QUESTION_COLUMNS)
      .maybeSingle(),
  ) as Row | null;
  if (!row) throw new ApiError('not_found');
  return json<AnswerLegalQuestionResponse>({ question: toLegalQuestion(row) });
});
