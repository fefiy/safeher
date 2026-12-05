// Who is who on the website. See docs/hackathon/00-shared-contract.md.
// The enum values stay as they are; only the labels and the home pages changed.
import type { UserRole } from '@/lib/types';

export const ROLE_LABEL: Record<UserRole, string> = {
  survivor: 'Survivor',
  sysadmin: 'Admin',
  coordinator: 'Partner admin',
  case_manager: 'Case admin',
  provider: 'Organisation staff',
  // Not used any more; kept so older accounts still show something.
  frontline: 'Frontline (old)',
  org_admin: 'Organisation admin (old)',
};

/** Sees and manages every case: case admins and the general admin. */
export function isCaseAdmin(role?: UserRole | null): boolean {
  return role === 'case_manager' || role === 'sysadmin';
}

/** Verifies organisations, adds their staff and reviews services. */
export function isPartnerAdmin(role?: UserRole | null): boolean {
  return role === 'coordinator' || role === 'sysadmin';
}

/** Works for one organisation and sees only its referrals. */
export function isOrgStaff(role?: UserRole | null): boolean {
  return role === 'provider';
}

/** Where each role lands after logging in. */
export function homeFor(role?: UserRole | null): string {
  switch (role) {
    case 'sysadmin':
      return '/admin';
    case 'coordinator':
      return '/admin/orgs';
    case 'provider':
      return '/org';
    case 'case_manager':
    case 'frontline':
    case 'org_admin':
      return '/portal';
    default:
      return '/my-cases';
  }
}
