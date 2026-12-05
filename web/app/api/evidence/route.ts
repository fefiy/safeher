import { randomUUID } from 'node:crypto';
import type { UploadEvidenceResponse } from '@/lib/contract';
import { issueScopedToken, optionalUser } from '@/lib/server/auth';
import { ApiError, clientIp, handler, json } from '@/lib/server/http';
import { HOUR, limit } from '@/lib/server/rateLimit';
import { EVIDENCE_BUCKET, db } from '@/lib/server/supabase';

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
};

/**
 * POST /api/evidence — multipart `file` (report photo). Saved under a random name in
 * the private evidence bucket; returns only the path for CreateReportRequest.evidencePaths.
 * Anonymous on purpose (reports can be anonymous), so it is rate-limited per IP.
 */
export const POST = handler(async (req: Request) => {
  limit([{ key: `evidence:ip:${clientIp(req)}`, limit: 40, windowMs: HOUR }]);
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof Blob) || file.size === 0 || file.size > MAX_BYTES) throw new ApiError('invalid');
  const ext = TYPES[file.type];
  if (!ext) throw new ApiError('invalid');

  const ownerId = optionalUser(req);
  const path = `reports/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${ext}`;
  const up = await db().storage.from(EVIDENCE_BUCKET).upload(path, file, { contentType: file.type });
  if (up.error) throw new ApiError('server');
  const uploadToken = issueScopedToken('evidence', `${path}|${ownerId ?? 'anon'}`);
  return json<UploadEvidenceResponse>({ path, uploadToken }, 201);
});
