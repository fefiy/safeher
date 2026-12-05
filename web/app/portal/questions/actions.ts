'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { isLawyer } from '@/lib/legal-questions';
import { getStaff } from '@/lib/portal';
import { createAdminClient } from '@/lib/supabase/server';

export type AnswerResult = { ok: true } | { ok: false };

const schema = z.object({
  id: z.string().uuid(),
  answer: z.string().trim().min(10).max(6000),
  refer: z.boolean(),
});

/** A legal provider answers (or refers to in-person legal aid). Only open questions can be answered. */
export async function answerQuestion(input: z.input<typeof schema>): Promise<AnswerResult> {
  const staff = await getStaff();
  if (!staff || !isLawyer(staff.profile)) return { ok: false };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false };

  const { data, error } = await createAdminClient()
    .from('legal_questions')
    .update({
      // Not redacted: a lawyer may give the phone number of a legal aid office.
      lawyer_answer: parsed.data.answer,
      status: parsed.data.refer ? 'referred' : 'answered',
      answered_by_profile: staff.userId,
      answered_at: new Date().toISOString(),
    })
    .eq('id', parsed.data.id)
    .eq('status', 'open')
    .select('id');
  if (error || !data?.length) return { ok: false };
  revalidatePath('/portal/questions');
  return { ok: true };
}
