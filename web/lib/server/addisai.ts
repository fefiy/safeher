import 'server-only';
import type { Language } from '@/lib/contract';
import { requireEnv } from './env';
import { ApiError } from './http';

/**
 * Addis AI (docs.addisassistant.com).
 *  - Speech-to-text: Scribe, POST /api/v1/scribe/transcribe?language=am|om|ti|en,
 *    multipart field `audio`, transcript at data.text.
 *  - Chat: POST /api/v1/chat_generate {prompt, target_language: am|om, system,
 *    conversation_history, generation_config}, reply at data.response_text.
 * Auth header: x-api-key.
 */
const BASE = 'https://api.addisassistant.com/api/v1';

export const STT_MAX_BYTES = 25 * 1024 * 1024;

export async function transcribe(audio: Blob, filename: string, language: Language): Promise<string> {
  const form = new FormData();
  form.append('audio', audio, filename);
  const url = new URL(`${BASE}/scribe/transcribe`);
  url.searchParams.set('language', language);
  url.searchParams.set('backend', language === 'en' ? 'turbo' : 'standard');
  url.searchParams.set('request_id', crypto.randomUUID());
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'x-api-key': requireEnv('ADDIS_AI_API_KEY') },
      body: form,
      cache: 'no-store',
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new ApiError('upstream');
  }
  if (res.status === 422) throw new ApiError('invalid');
  if (!res.ok) throw new ApiError('upstream');
  const body = (await res.json()) as { data?: { text?: string } };
  return (body.data?.text ?? '').trim();
}

export interface AddisChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** Native Addis chat for Amharic / Afaan Oromo. Returns the reply text. */
export async function addisChat(opts: {
  prompt: string;
  language: 'am' | 'om';
  system: string;
  history?: AddisChatMessage[];
}): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/chat_generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': requireEnv('ADDIS_AI_API_KEY') },
      body: JSON.stringify({
        prompt: opts.prompt,
        target_language: opts.language,
        system: opts.system,
        conversation_history: opts.history ?? [],
        generation_config: { temperature: 0.3, maxOutputTokens: 600 },
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(45_000),
    });
  } catch {
    throw new ApiError('upstream');
  }
  if (!res.ok) throw new ApiError('upstream');
  // Live API wraps the reply: {status, data: {response_text}}; older docs show it at the top level.
  const body = (await res.json()) as { response_text?: string; data?: { response_text?: string } };
  return (body.data?.response_text ?? body.response_text ?? '').trim();
}
