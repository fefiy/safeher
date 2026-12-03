'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getSession } from '@/lib/auth';
import { newQuestionCode } from '@/lib/legal-questions';
import { rateLimit } from '@/lib/rate-limit';
import { redactContactDetails } from '@/lib/rights';
import { createAdminClient } from '@/lib/supabase/server';
import { isStaffRole } from '@/lib/types';

export type AskLawyerResult = { ok: true; code: string } | { ok: false; error: 'login' | 'invalid' | 'rate_limited' | 'failed' };

const schema = z.object({
  question: z.string().trim().min(5).max(2000),
  lang: z.enum(['en', 'am', 'om', 'ti']),
  aiAnswer: z.string().max(4000).nullable(),
});

/** Saves her question for a lawyer. No name is stored with it; contact details are removed. */
export async function askLawyer(input: z.input<typeof schema>): Promise<AskLawyerResult> {
  const session = await getSession();
  if (!session || isStaffRole(session.profile?.role)) return { ok: false, error: 'login' };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'invalid' };
  if (!rateLimit(`lawyer:${session.userId}`, 5, 60 * 60_000)) return { ok: false, error: 'rate_limited' };

  const db = createAdminClient();
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = newQuestionCode();
    const { error } = await db.from('legal_questions').insert({
      code,
      language: parsed.data.lang,
      question: redactContactDetails(parsed.data.question),
      ai_answer: parsed.data.aiAnswer,
      status: 'open',
      asked_by: session.userId,
    });
    if (!error) {
      revalidatePath('/rights');
      revalidatePath('/my-cases');
      return { ok: true, code };
    }
    if (error.code !== '23505') break; // retry only on a duplicate code
  }
  console.error('[rights] could not save legal question');
  return { ok: false, error: 'failed' };
}
