import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { staffMfaRequired } from '@/lib/mfa';
import { requireEnv } from './env';
import { twoStepFromHeader, verifyTwoStep } from './staff-2fa';
import { ApiError } from './http';
import { db } from './supabase';

/**
 * App session token for the phone: base64url(payload).base64url(HMAC-SHA256).
 * Payload: { sub: userId, iat }. Signed with SESSION_SECRET.
 */
const TOKEN_TTL_SECONDS = 365 * 24 * 60 * 60;

function b64url(buf: Buffer | string) {
  return Buffer.from(buf).toString('base64url');
}

function sign(data: string, secret: string) {
  return createHmac('sha256', secret).update(data).digest('base64url');
}

export function issueToken(userId: string, now = Date.now(), secret = requireEnv('SESSION_SECRET')): string {
  const payload = b64url(JSON.stringify({ sub: userId, iat: Math.floor(now / 1000) }));
  return `${payload}.${sign(payload, secret)}`;
}

export function verifyToken(
  token: string,
  now = Date.now(),
  secret = requireEnv('SESSION_SECRET'),
): string | null {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const { sub, iat } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      iat?: number;
    };
    if (!sub || typeof iat !== 'number') return null;
    if (now / 1000 - iat > TOKEN_TTL_SECONDS) return null;
    return sub;
  } catch {
    return null;
  }
}

function bearer(req: Request): string | null {
  const h = req.headers.get('authorization');
  return h?.startsWith('Bearer ') ? h.slice(7).trim() : null;
}

/** The signed-in app user, or 401. */
export function requireUser(req: Request): string {
  const token = bearer(req);
  const userId = token ? verifyToken(token) : null;
  if (!userId) throw new ApiError('unauthorized');
  return userId;
}

/** The signed-in app user if a valid token is present (reports may be anonymous). */
export function optionalUser(req: Request): string | null {
  const token = bearer(req);
  return token ? verifyToken(token) : null;
}

export interface StaffMember {
  id: string;
  serviceId: string | null;
  role: 'caseworker' | 'lawyer';
}

/** Dashboard staff: Supabase Auth access token in the Authorization header. */
export async function requireStaff(req: Request): Promise<StaffMember> {
  const token = bearer(req);
  if (!token) throw new ApiError('unauthorized');
  const { data, error } = await db().auth.getUser(token);
  if (error || !data.user) throw new ApiError('unauthorized');
  if (staffMfaRequired() && !verifyTwoStep(twoStepFromHeader(req.headers.get('cookie')), data.user.id)) {
    throw new ApiError('forbidden');
  }
  const { data: staff } = await db()
    .from('staff')
    .select('id, service_id, role')
    .eq('id', data.user.id)
    .maybeSingle();
  if (!staff) throw new ApiError('forbidden');
  return { id: staff.id, serviceId: staff.service_id, role: staff.role };
}
