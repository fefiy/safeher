import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/ui/field';
import { getSession } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { ResetForm } from './reset-form';

export default async function ResetPasswordPage() {
  // The email link signs her in through /auth/confirm first.
  if (!(await getSession())) redirect('/forgot-password');
  const { t } = await getT();
  return (
    <AuthCard title={t.auth.resetTitle}>
      <ResetForm t={t.auth} />
    </AuthCard>
  );
}
