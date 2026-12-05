import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { requireEnv } from './env';

// After a staff member enters the emailed code, the server sets an httpOnly cookie:
// "<userId>.<expiresAt>.<HMAC-SHA256>", signed with SESSION_SECRET. Guards check it on
// every staff page, server action and staff API call.

export const TWO_STEP_COOKIE = 'sh_staff_2fa';
export const TWO_STEP_TTL_SECONDS = 12 * 60 * 60; // one working day

/** Development only: this code is accepted without an email. Never in production. */
export const DEV_CODE = '000000';
export const devCodeAllowed = () => process.env.NODE_ENV !== 'production';

function sign(data: string) {
  return createHmac('sha256', requireEnv('SESSION_SECRET')).update(`staff-2fa:${data}`).digest('base64url');
}

export function issueTwoStep(userId: string, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + TWO_STEP_TTL_SECONDS;
  return `${userId}.${exp}.${sign(`${userId}.${exp}`)}`;
}

/** True when the cookie was issued by this server, for this user, and has not expired. */
export function verifyTwoStep(value: string | undefined | null, userId: string, now = Date.now()): boolean {
  if (!value) return false;
  const [id, exp, sig] = value.split('.');
  if (!id || !exp || !sig || id !== userId || Number(exp) * 1000 < now) return false;
  try {
    const expected = Buffer.from(sign(`${id}.${exp}`));
    const given = Buffer.from(sig);
    return expected.length === given.length && timingSafeEqual(expected, given);
  } catch {
    return false;
  }
}

/** Reads our cookie from a raw Cookie header (API routes called with a bearer token). */
export function twoStepFromHeader(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === TWO_STEP_COOKIE) return decodeURIComponent(v.join('='));
  }
  return null;
}

export const twoStepCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: TWO_STEP_TTL_SECONDS,
};
