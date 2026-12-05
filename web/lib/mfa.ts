// Two-step sign-in for staff: password, then a 6-digit code sent to their work email.
// Staff accounts can open survivor cases, so a stolen password alone must not be enough.
// Survivors are not asked for it.
//
// On by default. Off when STAFF_MFA=off, or in the demo modes (seeded test logins and
// the role switcher would otherwise need an email code for every role).
// Outside production (npm run dev), the code 000000 is always accepted.

/** Server side. */
export function staffMfaRequired(): boolean {
  return (
    process.env.STAFF_MFA !== 'off' && process.env.DEMO_MODE !== 'true' && process.env.DASHBOARD_DEMO !== 'true'
  );
}

/** Browser side (set in next.config.ts from the same variables). */
export const staffMfaRequiredClient = process.env.NEXT_PUBLIC_STAFF_MFA === 'required';

export const MFA_PATH = '/mfa';
export const MFA_API = '/api/staff-2fa';

export function mfaUrl(next: string) {
  return `${MFA_PATH}?next=${encodeURIComponent(next)}`;
}
