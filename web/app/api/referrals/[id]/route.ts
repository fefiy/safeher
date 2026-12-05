import type { CaseStatus, UpdateReferralResponse } from '@/lib/contract';
import { requireStaff } from '@/lib/server/auth';
import { ApiError, check, handler, json, readJson, type Ctx } from '@/lib/server/http';
import { toReferral, type Row } from '@/lib/server/mappers';
import { updateReferralBody } from '@/lib/server/schemas';
import { db } from '@/lib/server/supabase';

const ORDER: CaseStatus[] = ['received', 'contacted', 'supported', 'closed'];

/**
 * PATCH /api/referrals/:id — caseworker updates a case (dashboard, Track D).
 * Auth: Supabase Auth access token. Staff can change only their own service's referrals.
 * The report status she sees with her case code follows the furthest referral.
 */
export const PATCH = handler(async (req: Request, ctx: Ctx<{ id: string }>) => {
  const staff = await requireStaff(req);
  const { id } = await ctx.params;
  const body = await readJson(req, updateReferralBody);
  const supabase = db();

  const current = check(
    await supabase
      .from('referrals')
      .select('id, report_id, service_id, reports(consent, case_manager_id)')
      .eq('id', id)
      .maybeSingle(),
  ) as Row | null;
  if (!current) throw new ApiError('not_found');

  const rep = (Array.isArray(current.reports) ? current.reports[0] : current.reports) as Row | null;
  const isOwnOrgService = Boolean(current.service_id && staff.serviceIds.includes(String(current.service_id)));
  const isCaseManager =
    staff.profileRole === 'case_manager' &&
    rep?.consent === 'want_help' &&
    (!rep.case_manager_id || rep.case_manager_id === staff.id);
  if (!isOwnOrgService && !isCaseManager && staff.profileRole !== 'sysadmin') {
    throw new ApiError('forbidden');
  }

  const row = check(
    await supabase
      .from('referrals')
      .update({
        status: body.status,
        ...(body.note !== undefined ? { note: body.note } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('id, report_id, service_id, status, updated_at, note')
      .single(),
  ) as Row;

  const all = (check(await supabase.from('referrals').select('status').eq('report_id', current.report_id)) ??
    []) as Row[];
  const furthest = all
    .map((r) => r.status as CaseStatus)
    .reduce((a, b) => (ORDER.indexOf(b) > ORDER.indexOf(a) ? b : a), 'received' as CaseStatus);
  check(await supabase.from('reports').update({ status: furthest }).eq('id', current.report_id));

  return json<UpdateReferralResponse>({ referral: toReferral(row) });
});
