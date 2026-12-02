import { AuthCard } from '@/components/ui/field';
import { getT } from '@/lib/i18n/server';
import { SignupForm } from './signup-form';

export default async function SignupPage() {
  const { locale, t } = await getT();
  return (
    <AuthCard title={t.auth.signupTitle} lead={t.auth.signupLead}>
      <SignupForm t={t.auth} locale={locale} />
    </AuthCard>
  );
}
