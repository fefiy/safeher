import { getSession } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { NEED_SERVICE_TYPES, NEED_OPTIONS, type NeedOption } from '@/lib/referral';
import { getService } from '@/lib/services';
import { isUsernameEmail } from '@/lib/username';
import { ReferralWizard } from './referral-wizard';

export const metadata = { title: 'Get help' };

export default async function NewReferralPage({
  searchParams,
}: {
  searchParams: Promise<{ service?: string }>;
}) {
  const { service: serviceParam } = await searchParams;
  const [{ t, locale }, session, picked] = await Promise.all([
    getT(),
    getSession(),
    serviceParam ? getService(serviceParam.slice(0, 100)) : Promise.resolve(null),
  ]);

  const need: NeedOption | null = picked
    ? (NEED_OPTIONS.find((n) => NEED_SERVICE_TYPES[n].includes(picked.category)) ?? null)
    : null;

  // Username accounts have no email, so "email is OK" is never offered to them.
  const canEmail = !session || !isUsernameEmail(session.email);

  return (
    <ReferralWizard
      t={t.referral}
      tv={t.voice}
      locale={locale}
      service={picked ? { id: picked.id, name: picked.name, need } : null}
      defaultSafeContact={
        canEmail && session?.profile?.safe_contact === 'email_ok' ? 'email_ok' : 'in_app_only'
      }
      canEmail={canEmail}
    />
  );
}
