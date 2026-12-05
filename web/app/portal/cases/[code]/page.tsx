import { redirect } from 'next/navigation';
import { getT } from '@/lib/i18n/server';
import { getStaff, getStaffCase, referralOptions } from '@/lib/portal';
import { NEED_OPTIONS } from '@/lib/referral';
import { getServices } from '@/lib/services';
import { OpenByCode } from '../../portal-client';
import { StaffCaseView } from './staff-case-view';

export const metadata = { title: 'Case' };
export const dynamic = 'force-dynamic';

export default async function StaffCasePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const staff = await getStaff();
  if (!staff) redirect('/login?next=/portal');
  // Organisation staff open their own referral for this case in /org (notification links land here).
  if (staff.profile.role === 'provider') redirect(`/org?case=${encodeURIComponent(decodeURIComponent(code))}`);
  const [{ t, locale }, c, services] = await Promise.all([getT(), getStaffCase(staff, decodeURIComponent(code)), getServices()]);

  if (!c) {
    const needs = NEED_OPTIONS.map((n) => ({ need: n, label: t.referral.needs.options[n].label }));
    return (
      <div className="max-w-2xl">
        <p className="mb-4 rounded-2xl bg-peach-soft px-4 py-3 text-sm text-ink">{t.portal.open.notAllowed}</p>
        <OpenByCode t={t.portal.open} needs={needs} />
      </div>
    );
  }
  // Case admins pick a verified organisation for each need.
  const options = c.fullAccess ? await referralOptions(c.priority === 'critical') : null;
  return (
    <StaffCaseView
      c={c}
      t={t}
      locale={locale}
      role={staff.profile.role}
      services={services}
      hasOrg={!!staff.profile.org_id}
      options={options}
    />
  );
}
