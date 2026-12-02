// Server only: uses ADDIS_AI_API_KEY / GROQ_API_KEY. Never logs the text.
import type { Language } from '@/lib/types';

const ADDIS_CHAT_URL = 'https://api.addisassistant.com/api/v1/chat_generate';
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const NAMES: Record<Language, string> = { en: 'English', am: 'Amharic', om: 'Afaan Oromo', ti: 'Tigrinya' };

export type TranslationEngine = 'none' | 'addis_ai' | 'groq';
export interface Translation {
  text: string | null;
  engine: TranslationEngine;
}

const INSTRUCTION =
  "Translate the text into English. It is a survivor's account for a case worker: translate faithfully and completely, keep her first-person voice, do not summarise, soften, add or explain anything. Output only the English translation.";

/** Amharic and Afaan Oromo: Addis AI, which was clearly more accurate than general models in our tests. */
async function viaAddis(text: string, from: 'am' | 'om'): Promise<string | null> {
  const key = process.env.ADDIS_AI_API_KEY;
  if (!key) return null;
  const res = await fetch(ADDIS_CHAT_URL, {
    method: 'POST',
    headers: { 'x-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: `${INSTRUCTION}\n\n${text}`,
      target_language: from,
      system: 'You are a precise translator into English. Output only the English translation.',
      generation_config: { temperature: 0.1, maxOutputTokens: 2048 },
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(String(res.status));
  const json = (await res.json()) as { response_text?: string; data?: { response_text?: string } };
  return (json.data?.response_text ?? json.response_text ?? '').trim() || null;
}

/** Tigrinya (not supported by Addis AI chat): Groq. */
async function viaGroq(text: string, from: Language): Promise<string | null> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  const res = await fetch(GROQ_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
      temperature: 0,
      messages: [
        { role: 'system', content: `The text is in ${NAMES[from]}. ${INSTRUCTION}` },
        { role: 'user', content: text },
      ],
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(String(res.status));
  const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return json.choices?.[0]?.message?.content?.trim() || null;
}

/**
 * English version of her words for staff who don't read her language. The original is
 * always kept. On failure returns null: no translation is better than a wrong one.
 */
export async function translateToEnglish(text: string, from: Language): Promise<Translation> {
  if (from === 'en') return { text, engine: 'none' };
  if (!text.trim()) return { text: null, engine: 'none' };
  try {
    if (from === 'am' || from === 'om') {
      const out = await viaAddis(text, from);
      return { text: out, engine: out ? 'addis_ai' : 'none' };
    }
    const out = await viaGroq(text, from);
    return { text: out, engine: out ? 'groq' : 'none' };
  } catch {
    console.error('[translate] failed');
    return { text: null, engine: 'none' };
  }
}
