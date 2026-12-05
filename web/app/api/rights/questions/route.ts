import type { CreateLegalQuestionResponse, ListLegalQuestionsResponse } from '@/lib/contract';
import { requireStaff } from '@/lib/server/auth';
import { ApiError, check, clientIp, handler, json, readJson } from '@/lib/server/http';
import { toLegalQuestion, type Row } from '@/lib/server/mappers';
import { DAY, HOUR, limit } from '@/lib/server/rateLimit';
import { createUniqueQuestionCode, QUESTION_COLUMNS, stripContactDetails } from '@/lib/server/rights';
import { createLegalQuestionBody } from '@/lib/server/schemas';
import { db } from '@/lib/server/supabase';

/**
 * POST /api/rights/questions — "Ask a lawyer anonymously" (SPEC M7). No user ID, no
 * token, no SMS: she keeps the returned code (Q-7315) to read the answer later.
 * Phone numbers and e-mail addresses are removed from the text before it is stored.
 */
export const POST = handler(async (req: Request) => {
  const body = await readJson(req, createLegalQuestionBody);
  const ip = clientIp(req);
  limit([
    { key: `lq:ip:${ip}`, limit: 8, windowMs: HOUR },
    { key: `lq:ip:day:${ip}`, limit: 20, windowMs: DAY },
  ]);

  const code = await createUniqueQuestionCode();
  const row = check(
    await db()
      .from('legal_questions')
      .insert({
        code,
        language: body.language,
        question: stripContactDetails(body.question),
        ai_answer: body.aiAnswer ? stripContactDetails(body.aiAnswer) : null,
      })
      .select(QUESTION_COLUMNS)
      .single(),
  ) as Row;

  return json<CreateLegalQuestionResponse>({ code, question: { ...toLegalQuestion(row), answeredBy: null } }, 201);
});

/** GET /api/rights/questions?status=open — lawyers' inbox (dashboard). */
export const GET = handler(async (req: Request) => {
  const staff = await requireStaff(req);
  if (staff.role !== 'lawyer' && staff.profileRole !== 'sysadmin') throw new ApiError('forbidden');
  const status = new URL(req.url).searchParams.get('status');

  let query = db().from('legal_questions').select(QUESTION_COLUMNS).order('created_at', { ascending: false }).limit(200);
  if (status === 'open' || status === 'answered' || status === 'referred') {
    query = query.eq('status', status);
  }
  const rows = (check(await query) ?? []) as Row[];
  return json<ListLegalQuestionsResponse>({ questions: rows.map(toLegalQuestion) });
});
