// Two-step sign-in (TOTP authenticator app) for staff. Staff accounts can open survivor
// cases, so a stolen password alone must not be enough. Survivors are not asked for it.
//
// On by default. Off when STAFF_MFA=off, or in the demo modes (seeded test logins and
// the role switcher would otherwise need an authenticator for every role).

export type Aal = 'aal1' | 'aal2' | null;

/** Server side. */
export function staffMfaRequired(): boolean {
  return (
    process.env.STAFF_MFA !== 'off' && process.env.DEMO_MODE !== 'true' && process.env.DASHBOARD_DEMO !== 'true'
  );
}

/** Browser side (set in next.config.ts from the same variables). */
export const staffMfaRequiredClient = process.env.NEXT_PUBLIC_STAFF_MFA === 'required';

/** The assurance level inside a Supabase access token (JWT claim `aal`). */
export function aalFromJwt(token: string): Aal {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')) as {
      aal?: string;
    };
    return payload.aal === 'aal2' ? 'aal2' : payload.aal === 'aal1' ? 'aal1' : null;
  } catch {
    return null;
  }
}

export const MFA_PATH = '/mfa';

export function mfaUrl(next: string) {
  return `${MFA_PATH}?next=${encodeURIComponent(next)}`;
}
