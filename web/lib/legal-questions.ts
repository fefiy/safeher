// Server only. Ask a lawyer (legal_questions). Reads use the service key after the same
// checks as the RLS policy: she sees only her own questions; legal providers see all,
// without any link to who asked.
import { randomInt } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/server';
import type { Language, Profile } from '@/lib/types';

export type QuestionStatus = 'open' | 'answered' | 'referred';

export interface LegalQuestion {
  id: string;
  code: string;
  language: Language;
  question: string;
  aiAnswer: string | null;
  status: QuestionStatus;
  lawyerAnswer: string | null;
  createdAt: string;
  answeredAt: string | null;
}

const COLUMNS = 'id, code, language, question, ai_answer, status, lawyer_answer, created_at, answered_at';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function newQuestionCode(): string {
  let s = 'Q-';
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

export function normalizeQuestionCode(code: string): string {
  let decoded = code;
  try {
    decoded = decodeURIComponent(code);
  } catch {
    return '';
  }
  return decoded.trim().toUpperCase().slice(0, 20);
}

export function isLawyer(p: Profile | null | undefined): boolean {
  return !!p && ((p.role === 'provider' && p.service_type === 'legal') || p.role === 'sysadmin');
}

function toQuestion(r: Record<string, unknown>): LegalQuestion {
  return {
    id: String(r.id),
    code: String(r.code),
    language: (r.language as Language) ?? 'en',
    question: String(r.question ?? ''),
    aiAnswer: (r.ai_answer as string | null) ?? null,
    status: (r.status as QuestionStatus) ?? 'open',
    lawyerAnswer: (r.lawyer_answer as string | null) ?? null,
    createdAt: String(r.created_at),
    answeredAt: (r.answered_at as string | null) ?? null,
  };
}

export async function listMyQuestions(userId: string): Promise<LegalQuestion[]> {
  try {
    const { data } = await createAdminClient()
      .from('legal_questions')
      .select(COLUMNS)
      .eq('asked_by', userId)
      .order('created_at', { ascending: false })
      .limit(50);
    return (data ?? []).map(toQuestion);
  } catch {
    return [];
  }
}

export async function getMyQuestion(userId: string, code: string): Promise<LegalQuestion | null> {
  const { data } = await createAdminClient()
    .from('legal_questions')
    .select(COLUMNS)
    .eq('code', normalizeQuestionCode(code))
    .eq('asked_by', userId)
    .maybeSingle();
  return data ? toQuestion(data) : null;
}

/** Lawyer inbox: open questions first (oldest first), then the latest answered ones. */
export async function listQuestionsForLawyer(): Promise<{ open: LegalQuestion[]; done: LegalQuestion[] }> {
  const db = createAdminClient();
  const [open, done] = await Promise.all([
    db.from('legal_questions').select(COLUMNS).eq('status', 'open').order('created_at', { ascending: true }).limit(100),
    db.from('legal_questions').select(COLUMNS).neq('status', 'open').order('answered_at', { ascending: false, nullsFirst: false }).limit(30),
  ]);
  return { open: (open.data ?? []).map(toQuestion), done: (done.data ?? []).map(toQuestion) };
}
