import 'server-only';
import { z } from 'zod';
import type { Language, RightsAskResponse } from '@/lib/contract';
import { randomCode } from '@/lib/phone';
import { addisChat } from './addisai';
import { env } from './env';
import { ApiError } from './http';
import { db } from './supabase';

/**
 * Know your rights (SPEC M7). The Python RAG service (rag/) answers from Ethiopian
 * law; this module calls it and handles the anonymous "Ask a lawyer" questions.
 */

const ragAnswer = z.discriminatedUnion('type', [
  z.object({ type: z.literal('sos') }),
  z.object({ type: z.literal('fallback') }),
  z.object({
    type: z.literal('answer'),
    text: z.string().min(1).max(8000),
    citations: z
      .array(
        z.object({
          lawName: z.string().max(300),
          article: z.string().max(60),
          title: z.string().max(400),
          excerpt: z.string().max(2000),
        }),
      )
      .max(10),
  }),
]);

export type RagResult = Exclude<RightsAskResponse, { type: 'fallback' }> | { type: 'fallback' };

/** null when the service is not configured or does not answer in time. */
export async function askRag(text: string, language: Language): Promise<RagResult | null> {
  const base = env('RAG_SERVICE_URL');
  if (!base) return null;
  try {
    const key = env('RAG_SERVICE_KEY');
    const res = await fetch(`${base.replace(/\/+$/, '')}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(key ? { 'x-rag-key': key } : {}) },
      body: JSON.stringify({ text, lang: language }),
      cache: 'no-store',
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) return null;
    const parsed = ragAnswer.safeParse(await res.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Same lines the Python service adds (rag/safeher_rag/answer.py DISCLAIMER). */
export const DISCLAIMER: Record<Language, string> = {
  en: 'General information, not legal advice.',
  am: 'ይህ አጠቃላይ መረጃ ነው፤ የሕግ ምክር አይደለም።',
  om: 'Kun odeeffannoo waliigalaa ti, gorsa seeraa miti.',
  ti: 'እዚ ሓፈሻዊ ሓበሬታ እዩ፣ ሕጋዊ ምኽሪ ኣይኮነን።',
};

/** Rights answers in Amharic / Afaan Oromo are written in English, then translated by Addis AI. */
export function translatesWithAddis(language: Language): language is 'am' | 'om' {
  return (language === 'am' || language === 'om') && Boolean(env('ADDIS_AI_API_KEY'));
}

/**
 * English legal answer → natural Amharic / Afaan Oromo (Groq's are weak in both).
 * Law names and article numbers are kept as they are. Returns null on failure.
 */
export async function translateAnswer(english: string, language: 'am' | 'om'): Promise<string | null> {
  const body = english.replace(DISCLAIMER.en, '').trim();
  const name = language === 'am' ? 'Amharic' : 'Afaan Oromo';
  try {
    const out = await addisChat({
      language,
      system: `You translate short legal explanations from English into ${name} for women in Ethiopia. Speak to her as a woman (feminine forms). Keep every law name and article number exactly (for example "Art. 564"). Do not add or remove any legal point. Output only the translation.`,
      prompt: `Translate into ${name}:\n\n${body}`,
    });
    const text = out.trim();
    // A reply that lost an article number is not a faithful translation.
    const numbers = (body.match(/Art\.\s*\d+/g) ?? []).map((a) => a.replace(/\D/g, ''));
    if (!text || numbers.some((n) => !text.includes(n))) {
      return null;
    }
    return `${text}\n\n${DISCLAIMER[language]}`;
  } catch {
    return null;
  }
}

/**
 * Removes phone numbers and e-mail addresses before a question is stored, so a
 * question can't point back to her (SPEC M7: no user ID, phone numbers stripped).
 */
export function stripContactDetails(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[removed]')
    .replace(/(?:\+|00)?\d[\d\s\-().]{7,}\d/g, (m) => (m.replace(/\D/g, '').length >= 9 ? '[removed]' : m));
}

/** A question code (Q-7315) not in use yet. */
export async function createUniqueQuestionCode(): Promise<string> {
  for (let attempt = 0; attempt < 12; attempt++) {
    const digits = attempt < 6 ? 4 : attempt < 10 ? 5 : 6;
    const code = randomCode('Q', digits);
    const { data, error } = await db().from('legal_questions').select('id').eq('code', code).maybeSingle();
    if (error) throw new ApiError('server');
    if (!data) return code;
  }
  throw new ApiError('server');
}

export const QUESTION_COLUMNS =
  'id, code, language, question, ai_answer, status, lawyer_answer, answered_by, answered_by_profile, created_at';
