import { AuthCard } from '@/components/ui/field';
import { getT } from '@/lib/i18n/server';
import { LoginForm } from './login-form';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const [{ t }, { next }] = await Promise.all([getT(), searchParams]);
  return (
    <AuthCard title={t.auth.loginTitle} lead={t.auth.loginLead}>
      <LoginForm t={t.auth} next={next ?? null} />
    </AuthCard>
  );
}
