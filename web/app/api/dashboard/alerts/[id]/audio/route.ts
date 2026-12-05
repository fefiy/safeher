import { requireStaff } from '@/lib/server/auth';
import { ApiError, check, handler, json, type Ctx } from '@/lib/server/http';
import type { Row } from '@/lib/server/mappers';
import { db, signedEvidenceUrl } from '@/lib/server/supabase';

/** GET /api/dashboard/alerts/:id/audio — 5-minute links to an alert's audio chunks (caseworkers). */
export const GET = handler(async (req: Request, ctx: Ctx<{ id: string }>) => {
  const staff = await requireStaff(req);
  if (
    staff.profileRole !== 'case_manager' &&
    staff.profileRole !== 'coordinator' &&
    staff.profileRole !== 'sysadmin'
  ) {
    throw new ApiError('forbidden');
  }
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError('not_found');

  const rows = (check(
    await db().from('recordings').select('file_path, chunk_no').eq('alert_id', id).order('chunk_no'),
  ) ?? []) as Row[];
  const items = (
    await Promise.all(
      rows.map(async (r) => {
        const url = await signedEvidenceUrl(String(r.file_path));
        return url ? { kind: 'audio' as const, url, label: `Part ${Number(r.chunk_no) + 1}` } : null;
      }),
    )
  ).filter(Boolean);
  return json({ items });
});
