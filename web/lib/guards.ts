import { redirect } from 'next/navigation';
import { getSession, type SessionInfo } from '@/lib/auth';
import { mfaUrl, staffMfaRequired } from '@/lib/mfa';
import { homeFor } from '@/lib/roles';
import { isStaffRole, type UserRole } from '@/lib/types';

/** Any logged-in user. */
export async function requireUser(next = '/'): Promise<SessionInfo> {
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(next)}`);
  return session;
}

/** Survivor pages: staff are sent to their own home page. */
export async function requireSurvivor(next = '/my-cases'): Promise<SessionInfo> {
  const session = await requireUser(next);
  const role = session.profile?.role;
  if (isStaffRole(role)) redirect(homeFor(role));
  return session;
}

/**
 * Staff pages, optionally limited to some roles (sysadmin always passes). Survivors go to
 * My cases; staff without the right role go to their own home page: provider → /org,
 * coordinator → /admin/orgs, case_manager → /portal, sysadmin → /admin.
 */
export async function requireStaff(roles?: UserRole[], next = '/portal'): Promise<SessionInfo> {
  const session = await requireUser(next);
  const role = session.profile?.role;
  if (!isStaffRole(role)) redirect('/my-cases');
  if (staffMfaRequired() && !session.twoStep) redirect(mfaUrl(next));
  if (roles && role !== 'sysadmin' && !roles.includes(role!)) {
    const home = homeFor(role);
    // Avoid a redirect loop when the role's own home is the page that refused it.
    redirect(home === next ? '/' : home);
  }
  return session;
}
