import { requireStaff } from '@/lib/guards';
import { getT } from '@/lib/i18n/server';
import { IntakeForm } from './intake-form';

export const metadata = { title: 'Walk-in intake' };

export default async function IntakePage() {
  await requireStaff(['frontline', 'case_manager'], '/portal/intake');
  const { t } = await getT();
  return <IntakeForm t={t.portal.intake} r={t.referral} />;
}
