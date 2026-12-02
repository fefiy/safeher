import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/server';
import { translateToEnglish } from '@/lib/translate';
import type { Language } from '@/lib/types';

// Saves one voice note with her case: audio → private `voice-notes` bucket, transcript in
// the language she spoke + English translation → `voice_notes`. Only for her own case.
// Audio and text are never logged.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BUCKET = 'voice-notes';
const MAX_BYTES = 10 * 1024 * 1024;
const LANGS = new Set<Language>(['am', 'om', 'ti', 'en']);
const SOURCES = new Set(['referral', 'assist', 'rights']);

function extFor(type: string) {
  if (type.includes('mp4')) return { ext: 'm4a', mime: 'audio/mp4' };
  if (type.includes('ogg')) return { ext: 'ogg', mime: 'audio/ogg' };
  if (type.includes('wav')) return { ext: 'wav', mime: 'audio/wav' };
  if (type.includes('mpeg')) return { ext: 'mp3', mime: 'audio/mpeg' };
  return { ext: 'webm', mime: 'audio/webm' };
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }
  const audio = form.get('audio');
  const code = String(form.get('code') ?? '').slice(0, 40);
  const lang = String(form.get('lang') ?? '') as Language;
  const transcript = String(form.get('transcript') ?? '').trim().slice(0, 10_000);
  const seconds = Math.round(Number(form.get('seconds') ?? 0));
  const source = String(form.get('source') ?? 'referral');

  if (!(audio instanceof Blob) || audio.size === 0 || !code || !transcript) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }
  if (audio.size > MAX_BYTES) return NextResponse.json({ error: 'too_large' }, { status: 413 });
  if (!LANGS.has(lang) || !SOURCES.has(source)) return NextResponse.json({ error: 'bad_request' }, { status: 400 });

  const db = createAdminClient();
  const { data: report } = await db
    .from('reports')
    .select('id')
    .eq('case_code', code)
    .eq('survivor_id', session.userId)
    .maybeSingle<{ id: string }>();
  if (!report) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  const id = crypto.randomUUID();
  const { ext, mime } = extFor(audio.type);
  const path = `${report.id}/${id}.${ext}`;

  const [upload, translation] = await Promise.all([
    db.storage.from(BUCKET).upload(path, await audio.arrayBuffer(), { contentType: mime, upsert: false }),
    translateToEnglish(transcript, lang),
  ]);
  if (upload.error) {
    console.error('[voice] upload failed');
    return NextResponse.json({ error: 'failed' }, { status: 502 });
  }

  const { error } = await db.from('voice_notes').insert({
    id,
    report_id: report.id,
    survivor_id: session.userId,
    storage_path: path,
    mime_type: mime,
    duration_seconds: Number.isFinite(seconds) ? Math.min(Math.max(seconds, 0), 600) : null,
    language: lang,
    transcript,
    transcript_en: translation.text,
    translation_engine: translation.engine,
    source,
  });
  if (error) {
    console.error('[voice] row insert failed', error.code);
    await db.storage.from(BUCKET).remove([path]);
    return NextResponse.json({ error: 'failed' }, { status: 502 });
  }

  await db.from('case_events').insert({
    report_id: report.id,
    actor_id: session.userId,
    actor_kind: 'survivor',
    type: 'voice_note_added',
    data: { language: lang, translated: translation.text !== null },
  });

  return NextResponse.json({ ok: true, id, translated: translation.text !== null });
}
