import { timingSafeEqual } from 'node:crypto';
import { ApiError, check, handler, json } from '@/lib/server/http';
import type { Row } from '@/lib/server/mappers';
import { EVIDENCE_BUCKET, db } from '@/lib/server/supabase';

const SOS_AUDIO_RETENTION_DAYS = 90;

function authorised(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * GET /api/cron/retention — daily clean-up (Vercel Cron sends `Authorization: Bearer
 * $CRON_SECRET`). Deletes SOS audio chunks that never became part of a case, 90 days after
 * the alert ended (files first, then rows), then runs apply_retention() for the rest.
 * Returns counts only.
 */
export const GET = handler(async (req: Request) => {
  if (!authorised(req)) throw new ApiError('unauthorized');
  const supabase = db();
  const cutoff = new Date(Date.now() - SOS_AUDIO_RETENTION_DAYS * 86_400_000).toISOString();

  const ended = (check(
    await supabase.from('alerts').select('id').not('ended_at', 'is', null).lt('ended_at', cutoff).limit(500),
  ) ?? []) as Row[];
  const alertIds = ended.map((a) => String(a.id));

  let audio = 0;
  if (alertIds.length) {
    const chunks = (check(
      await supabase.from('recordings').select('id, file_path').in('alert_id', alertIds).is('report_id', null).limit(1000),
    ) ?? []) as Row[];
    for (let i = 0; i < chunks.length; i += 100) {
      const batch = chunks.slice(i, i + 100);
      const { error } = await supabase.storage.from(EVIDENCE_BUCKET).remove(batch.map((c) => String(c.file_path)));
      if (error) throw new ApiError('server');
      check(await supabase.from('recordings').delete().in('id', batch.map((c) => String(c.id))));
      audio += batch.length;
    }
  }

  const rows = check(await supabase.rpc('apply_retention')) as Record<string, number> | null;
  return json({ ok: true, deleted: { sos_audio: audio, ...(rows ?? {}) } });
});
