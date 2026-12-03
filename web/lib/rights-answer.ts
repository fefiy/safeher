// Server only. Know your rights answers.
// 1. The Python RAG service (RAG_SERVICE_URL + /ask), when it is running.
// 2. Otherwise a built-in answerer that may only use the vetted LAW_ARTICLES list: the model
//    picks article ids and writes the answer; citations always come from our own list, so a
//    model can never invent a law or an article number.
// Question and answer text are never logged.
import { z } from 'zod';
import { glossaryHint, keepsSafetyTerms } from '@/lib/glossary';
import { LAW_ARTICLES, RIGHTS_TOPICS, articleById } from '@/lib/rights';
import { translateToEnglish } from '@/lib/translate';
import type { Language } from '@/lib/types';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const ADDIS_CHAT_URL = 'https://api.addisassistant.com/api/v1/chat_generate';
const NAMES: Record<Language, string> = { en: 'English', am: 'Amharic', om: 'Afaan Oromo', ti: 'Tigrinya' };

export interface Citation {
  lawName: string;
  article: string;
  title?: string;
  excerpt?: string;
}

export type RightsResult =
  | { type: 'sos' }
  | { type: 'answer'; text: string; citations: Citation[]; source: 'rag' | 'builtin'; answerLang: Language }
  | { type: 'fallback'; suggestedServiceIds: string[] };

// ---------------------------------------------------------------------------
// 1. Python RAG
// ---------------------------------------------------------------------------
const ragSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('sos') }),
  z.object({ type: z.literal('fallback'), suggestedServiceIds: z.array(z.string()).optional() }),
  z.object({
    type: z.literal('answer'),
    text: z.string().min(1),
    citations: z
      .array(
        z.object({
          lawName: z.string(),
          article: z.union([z.string(), z.number()]).transform(String),
          title: z.string().optional(),
          excerpt: z.string().optional(),
        }),
      )
      .default([]),
  }),
]);

/** null when the service is not configured, not running or returned something unexpected. */
export async function askRag(text: string, lang: Language): Promise<RightsResult | null> {
  const base = process.env.RAG_SERVICE_URL;
  if (!base) return null;
  try {
    const res = await fetch(`${base.replace(/\/$/, '')}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, lang }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) return null;
    const parsed = ragSchema.safeParse(await res.json());
    if (!parsed.success) return null;
    const r = parsed.data;
    if (r.type === 'sos') return r;
    if (r.type === 'fallback') return { type: 'fallback', suggestedServiceIds: r.suggestedServiceIds ?? [] };
    return { type: 'answer', text: r.text, citations: r.citations, source: 'rag', answerLang: lang };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// 2. Built-in answerer (vetted articles only)
// ---------------------------------------------------------------------------
async function groq(system: string, user: string, json: boolean): Promise<string | null> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  const res = await fetch(GROQ_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
      temperature: 0.1,
      max_tokens: 1200,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) return null;
  const body = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return body.choices?.[0]?.message?.content?.trim() || null;
}

async function addis(prompt: string, system: string, lang: 'am' | 'om'): Promise<string | null> {
  const key = process.env.ADDIS_AI_API_KEY;
  if (!key) return null;
  const res = await fetch(ADDIS_CHAT_URL, {
    method: 'POST',
    headers: { 'x-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, target_language: lang, system, generation_config: { temperature: 0.2, maxOutputTokens: 1200 } }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) return null;
  const body = (await res.json()) as { response_text?: string; data?: { response_text?: string } };
  return (body.data?.response_text ?? body.response_text ?? '').trim() || null;
}

const LAW_CONTEXT = [
  ...LAW_ARTICLES.map((a) => `[${a.id}] ${a.law}, ${a.article} — ${a.title}: ${a.summary}`),
  '',
  'General points (no article number, may be used without citing):',
  ...RIGHTS_TOPICS.flatMap((t) => t.points.map((p) => `- ${p}`)),
].join('\n');

const PICK_SYSTEM = `You help women in Ethiopia understand their legal rights. You may ONLY use the law notes below — never other laws, never article numbers that are not listed.
${LAW_CONTEXT}

Answer the user's question using only these notes. Rules:
- Simple, calm, everyday English, at most 6 short sentences. Believe her; never blame her.
- Mention the law and article in the text when you rely on one (e.g. "Criminal Code Art. 564").
- Never predict the outcome of her case and never tell her what she must do; explain her options.
- If she may be in danger, start with: call the police on 991.
- If the notes do not answer the question, set "match" to false.
Return JSON only: {"match": true|false, "articleIds": ["id", ...], "answer": "..."}`;

const pickSchema = z.object({
  match: z.boolean(),
  articleIds: z.array(z.string()).default([]),
  answer: z.string().default(''),
});

function parseJson(text: string): unknown {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

/** Puts the English answer into her language, keeping law names and article numbers. */
async function intoLanguage(answer: string, lang: Language): Promise<string | null> {
  if (lang === 'en') return answer;
  const system = `You translate legal information for women in Ethiopia into ${NAMES[lang]}. Translate faithfully into simple everyday ${NAMES[lang]}. Keep law names and article numbers (e.g. "Art. 564"). Do not add, remove or soften anything; translate rape as rape, never as beating. ${glossaryHint(lang)} Output only the translation.`;
  try {
    const out =
      lang === 'am' || lang === 'om'
        ? await addis(`Translate into ${NAMES[lang]}:\n\n${answer}`, system, lang)
        : await groq(system, answer, false);
    // A translation that softened a word about violence is not shown; she gets English instead.
    return out && keepsSafetyTerms(lang, answer, out) ? out : null;
  } catch {
    return null;
  }
}

/** null when no model is reachable. */
export async function askBuiltin(text: string, lang: Language): Promise<RightsResult | null> {
  try {
    const english = lang === 'en' ? text : (await translateToEnglish(text, lang)).text;
    if (!english) return null;
    const raw = await groq(PICK_SYSTEM, english, true);
    if (!raw) return null;
    const parsed = pickSchema.safeParse(parseJson(raw));
    if (!parsed.success) return null;
    const ids = parsed.data.articleIds.filter((id) => articleById(id));
    if (!parsed.data.match || !parsed.data.answer.trim()) return { type: 'fallback', suggestedServiceIds: [] };

    const translated = await intoLanguage(parsed.data.answer.trim(), lang);
    const citations: Citation[] = ids.map((id) => {
      const a = articleById(id)!;
      return { lawName: a.law, article: a.article, title: a.title, excerpt: a.summary };
    });
    return {
      type: 'answer',
      text: translated ?? parsed.data.answer.trim(),
      citations,
      source: 'builtin',
      answerLang: translated ? lang : 'en',
    };
  } catch {
    return null;
  }
}
