import { requireStaff } from '@/lib/server/auth';
import { ApiError, check, handler, json, type Ctx } from '@/lib/server/http';
import type { Row } from '@/lib/server/mappers';
import { db, signedEvidenceUrl } from '@/lib/server/supabase';

/**
 * GET /api/dashboard/referrals/:id/evidence — short-lived (5 min) links to the photos
 * and SOS audio of a report, only for staff of the service it was referred to.
 */
export const GET = handler(async (req: Request, ctx: Ctx<{ id: string }>) => {
  const staff = await requireStaff(req);
  const { id } = await ctx.params;
  const supabase = db();
  const referral = check(
    await supabase
      .from('referrals')
      .select('service_id, reports(id, evidence_paths)')
      .eq('id', id)
      .maybeSingle(),
  ) as Row | null;
  if (!referral) throw new ApiError('not_found');
  if (!staff.serviceId || referral.service_id !== staff.serviceId) throw new ApiError('forbidden');

  const report = (Array.isArray(referral.reports) ? referral.reports[0] : referral.reports) as Row;
  const photos = ((report.evidence_paths as string[] | null) ?? []).map((path, i) => ({
    kind: 'photo' as const,
    path,
    label: `Photo ${i + 1}`,
  }));
  const recordings = (check(
    await supabase.from('recordings').select('file_path, chunk_no').eq('report_id', report.id).order('chunk_no'),
  ) ?? []) as Row[];
  const audio = recordings.map((r) => ({
    kind: 'audio' as const,
    path: String(r.file_path),
    label: `SOS audio ${Number(r.chunk_no) + 1}`,
  }));

  const items = (
    await Promise.all(
      [...photos, ...audio].map(async (e) => {
        const url = await signedEvidenceUrl(e.path);
        return url ? { kind: e.kind, url, label: e.label } : null;
      }),
    )
  ).filter(Boolean);
  return json({ items });
});
