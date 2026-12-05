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
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError('not_found');
  const supabase = db();
  const referral = check(
    await supabase
      .from('referrals')
      .select('service_id, status, need, added_by, reports(id, consent, case_manager_id, evidence_paths)')
      .eq('id', id)
      .maybeSingle(),
  ) as Row | null;
  if (!referral) throw new ApiError('not_found');

  const report = (Array.isArray(referral.reports) ? referral.reports[0] : referral.reports) as Row | null;
  if (!report) throw new ApiError('not_found');

  const isOwnOrgService = Boolean(referral.service_id && staff.serviceIds.includes(String(referral.service_id)));
  const isCaseManager =
    staff.profileRole === 'case_manager' &&
    report.consent === 'want_help' &&
    (!report.case_manager_id || report.case_manager_id === staff.id);
  const isSysAdmin = staff.profileRole === 'sysadmin';
  if (!isOwnOrgService && !isCaseManager && !isSysAdmin) throw new ApiError('forbidden');

  if (report.consent !== 'want_help') throw new ApiError('forbidden');

  if (!isCaseManager && !isSysAdmin) {
    if (referral.status === 'suggested') throw new ApiError('forbidden');
    if (referral.need) {
      const consents = (check(
        await supabase
          .from('consents')
          .select('fields')
          .eq('report_id', report.id)
          .eq('need', referral.need)
          .is('revoked_at', null),
      ) ?? []) as Row[];
      const allowed = consents.some((c) => Array.isArray(c.fields) && c.fields.includes('description'));
      if (!allowed) throw new ApiError('forbidden');
    } else if (referral.added_by && referral.added_by !== 'survivor') {
      throw new ApiError('forbidden');
    }
  }

  await supabase
    .from('access_log')
    .insert({ staff_id: staff.id, report_id: report.id, action: 'view_evidence' })
    .then(() => {}, () => {});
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
