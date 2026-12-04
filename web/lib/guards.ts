import { redirect } from 'next/navigation';
import { getSession, type SessionInfo } from '@/lib/auth';
import { mfaUrl, staffMfaRequired } from '@/lib/mfa';
import { isStaffRole, type UserRole } from '@/lib/types';

/** Any logged-in user. */
export async function requireUser(next = '/'): Promise<SessionInfo> {
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(next)}`);
  return session;
}

/** Survivor pages: staff are sent to the portal. */
export async function requireSurvivor(next = '/my-cases'): Promise<SessionInfo> {
  const session = await requireUser(next);
  if (isStaffRole(session.profile?.role)) redirect('/portal');
  return session;
}

/** Staff pages, optionally limited to some roles. Survivors are sent to My cases. */
export async function requireStaff(roles?: UserRole[], next = '/portal'): Promise<SessionInfo> {
  const session = await requireUser(next);
  const role = session.profile?.role;
  if (!isStaffRole(role)) redirect('/my-cases');
  if (staffMfaRequired() && session.aal !== 'aal2') redirect(mfaUrl(next));
  if (roles && role !== 'sysadmin' && !roles.includes(role!)) redirect('/portal');
  return session;
}
