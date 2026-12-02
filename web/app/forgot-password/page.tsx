import { AuthCard } from '@/components/ui/field';
import { getT } from '@/lib/i18n/server';
import { ForgotForm } from './forgot-form';

export default async function ForgotPasswordPage() {
  const { t } = await getT();
  return (
    <AuthCard title={t.auth.forgotTitle} lead={t.auth.forgotLead}>
      <ForgotForm t={t.auth} />
    </AuthCard>
  );
}
