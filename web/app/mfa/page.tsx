import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/ui/field';
import { requireUser } from '@/lib/guards';
import { MFA_PATH, staffMfaRequired } from '@/lib/mfa';
import { safeNext } from '@/lib/safe-redirect';
import { isStaffRole } from '@/lib/types';
import { MfaStep } from './mfa-step';

export const metadata = { title: 'SafeHer', robots: { index: false, follow: false } };

/** Second sign-in step for staff (6-digit code sent by email). Survivors never see it. */
export default async function MfaPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const target = safeNext(next, '/portal');
  const session = await requireUser(MFA_PATH);
  if (!isStaffRole(session.profile?.role)) redirect('/my-cases');
  if (!staffMfaRequired() || session.twoStep) redirect(target);
  return (
    <AuthCard title="Staff sign-in" lead="One more step to keep survivor cases safe.">
      <MfaStep next={target} />
    </AuthCard>
  );
}
