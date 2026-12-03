import type { Language, SttResponse } from '@/lib/contract';
import { STT_MAX_BYTES, transcribe } from '@/lib/server/addisai';
import { ApiError, clientIp, handler, json } from '@/lib/server/http';
import { HOUR, limit } from '@/lib/server/rateLimit';

const LANGS: Language[] = ['en', 'am', 'om', 'ti'];

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/stt — a voice note → text with Addis AI Scribe; she reviews it before sending.
 * Used by the mobile app (multipart `file` + `language`) and the website recorder
 * (`audio` + `lang`); both field names are accepted. The audio is only held in memory for
 * this request: never stored, never logged, and neither is the transcript.
 */
export const POST = handler(async (req: Request) => {
  limit([{ key: `stt:ip:${clientIp(req)}`, limit: 60, windowMs: HOUR }]);
  const form = await req.formData().catch(() => null);
  const file = form?.get('file') ?? form?.get('audio');
  const language = (form?.get('language') ?? form?.get('lang') ?? 'am') as Language;
  if (!(file instanceof Blob) || file.size === 0 || file.size > STT_MAX_BYTES) throw new ApiError('invalid');
  if (!LANGS.includes(language)) throw new ApiError('invalid');

  const type = file.type || 'audio/webm';
  const fallbackName = `voice-note.${type.includes('mp4') || type.includes('m4a') ? 'm4a' : type.includes('ogg') ? 'ogg' : type.includes('wav') ? 'wav' : 'webm'}`;
  const name = file instanceof File && file.name && file.name !== 'blob' ? file.name : fallbackName;
  const text = await transcribe(file, name, language);
  return json<SttResponse>({ text, language });
});
