import type { AlertAudioResponse } from '@/lib/contract';
import { ownAlert } from '@/lib/server/alerts';
import { requireUser } from '@/lib/server/auth';
import { ApiError, check, handler, json, type Ctx } from '@/lib/server/http';
import type { Row } from '@/lib/server/mappers';
import { MINUTE, limit } from '@/lib/server/rateLimit';
import { EVIDENCE_BUCKET, db } from '@/lib/server/supabase';

const MAX_BYTES = 5 * 1024 * 1024; // a 15 s 16 kHz mono WAV is ~480 KB

/**
 * POST /api/alerts/:id/audio — multipart `file` (WAV) + `chunkNo`. Stored in the
 * private evidence bucket at alerts/<id>/<chunk>.wav; only the path is saved.
 * Uploads are accepted after "I'm safe" too, so the last chunks are not lost.
 */
export const POST = handler(async (req: Request, ctx: Ctx<{ id: string }>) => {
  const userId = requireUser(req);
  const { id } = await ctx.params;
  limit([{ key: `alertaudio:${id}`, limit: 30, windowMs: MINUTE }]);
  await ownAlert(userId, id);

  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  const chunkNo = Number(form?.get('chunkNo'));
  if (!(file instanceof Blob) || !Number.isInteger(chunkNo) || chunkNo < 0 || chunkNo > 100_000) {
    throw new ApiError('invalid');
  }
  if (file.size === 0 || file.size > MAX_BYTES) throw new ApiError('invalid');

  const path = `alerts/${id}/${String(chunkNo).padStart(5, '0')}.wav`;
  const supabase = db();
  const up = await supabase.storage
    .from(EVIDENCE_BUCKET)
    .upload(path, file, { contentType: 'audio/wav', upsert: true });
  if (up.error) throw new ApiError('server');

  const row = check(
    await supabase
      .from('recordings')
      .upsert({ alert_id: id, file_path: path, chunk_no: chunkNo }, { onConflict: 'alert_id,chunk_no' })
      .select('id')
      .single(),
  ) as Row;
  return json<AlertAudioResponse>({ ok: true, recordingId: String(row.id), chunkNo }, 201);
});
