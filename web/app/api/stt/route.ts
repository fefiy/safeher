import type { Language, SttResponse } from '@/lib/contract';
import { STT_MAX_BYTES, transcribe } from '@/lib/server/addisai';
import { ApiError, clientIp, handler, json } from '@/lib/server/http';
import { HOUR, limit } from '@/lib/server/rateLimit';

const LANGS: Language[] = ['en', 'am', 'om', 'ti'];

/**
 * POST /api/stt — multipart `file` (voice note) + `language`. Addis AI Scribe turns it
 * into text, which she reviews before sending. The audio is not stored.
 */
export const POST = handler(async (req: Request) => {
  limit([{ key: `stt:ip:${clientIp(req)}`, limit: 60, windowMs: HOUR }]);
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  const language = (form?.get('language') ?? 'am') as Language;
  if (!(file instanceof Blob) || file.size === 0 || file.size > STT_MAX_BYTES) throw new ApiError('invalid');
  if (!LANGS.includes(language)) throw new ApiError('invalid');

  const name = file instanceof File && file.name ? file.name : 'voice-note.m4a';
  const text = await transcribe(file, name, language);
  return json<SttResponse>({ text, language });
});
