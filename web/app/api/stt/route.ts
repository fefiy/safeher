import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { clientKey, rateLimit } from '@/lib/rate-limit';

// Speech-to-text through Addis AI Scribe (am, om, ti, en).
// The audio is only held in memory for this request and forwarded; it is never written
// to disk, a bucket or the logs. Transcript text is never logged either.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SCRIBE_URL = 'https://api.addisassistant.com/api/v1/scribe/transcribe';
const LANGS = new Set(['am', 'om', 'ti', 'en']);
const MAX_BYTES = 10 * 1024 * 1024; // ~3 minutes of opus is far below this

export async function POST(request: Request) {
  // Open to visitors without an account (Assist bot), with a tighter limit for them.
  const session = await getSession();
  const limitKey = session ? `stt:user:${session.userId}` : `stt:ip:${clientKey(request)}`;
  if (!rateLimit(limitKey, session ? 40 : 15, 10 * 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  const key = process.env.ADDIS_AI_API_KEY;
  if (!key) return NextResponse.json({ error: 'not_configured' }, { status: 503 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }
  const audio = form.get('audio');
  const lang = String(form.get('lang') ?? 'am');
  if (!(audio instanceof Blob) || audio.size === 0) {
    return NextResponse.json({ error: 'empty' }, { status: 400 });
  }
  if (audio.size > MAX_BYTES) return NextResponse.json({ error: 'too_large' }, { status: 413 });
  if (!LANGS.has(lang)) return NextResponse.json({ error: 'unsupported_language' }, { status: 400 });

  const upstream = new FormData();
  const type = audio.type || 'audio/webm';
  const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : type.includes('wav') ? 'wav' : 'webm';
  upstream.append('audio', new Blob([await audio.arrayBuffer()], { type }), `voice.${ext}`);

  const url = new URL(SCRIBE_URL);
  url.searchParams.set('language', lang);
  url.searchParams.set('backend', 'turbo');
  url.searchParams.set('request_id', crypto.randomUUID());

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'x-api-key': key },
      body: upstream,
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) {
      console.error('[stt] upstream status', res.status);
      return NextResponse.json({ error: 'failed' }, { status: 502 });
    }
    const json = (await res.json()) as { data?: { text?: string; transcription?: string } };
    const text = (json.data?.text ?? json.data?.transcription ?? '').trim();
    if (!text) return NextResponse.json({ error: 'empty' }, { status: 422 });
    return NextResponse.json({ text }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    console.error('[stt] upstream request failed');
    return NextResponse.json({ error: 'failed' }, { status: 502 });
  }
}
