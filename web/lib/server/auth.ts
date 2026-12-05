import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { staffMfaRequired } from '@/lib/mfa';
import { isStaffRole, type ServiceType, type UserRole } from '@/lib/types';
import { requireEnv } from './env';
import { twoStepFromHeader, verifyTwoStep } from './staff-2fa';
import { ApiError } from './http';
import { db } from './supabase';

/**
 * App session token for the phone: base64url(payload).base64url(HMAC-SHA256).
 * Payload: { sub: userId, iat }. Signed with SESSION_SECRET.
 */
const TOKEN_TTL_SECONDS = 365 * 24 * 60 * 60;
export const SCOPED_TOKEN_TTL_SECONDS = 24 * 60 * 60;

function b64url(buf: Buffer | string) {
  return Buffer.from(buf).toString('base64url');
}

function sign(data: string, secret: string) {
  return createHmac('sha256', secret).update(data).digest('base64url');
}

function verifySignedPayload(token: string, secret: string): Record<string, unknown> | null {
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!payload || !sig || sig.includes('.')) return null;
  const expected = Buffer.from(sign(payload, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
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
  const parsed = verifySignedPayload(token, secret);
  if (!parsed) return null;
  const { sub, iat, sc } = parsed;
  if (sc !== undefined || typeof sub !== 'string' || !sub || typeof iat !== 'number') return null;
  if (now / 1000 - iat > TOKEN_TTL_SECONDS) return null;
  return sub;
}

/**
 * Issues a purpose-bound HMAC token (e.g., for an anonymous evidence upload or report referral capability).
 */
export function issueScopedToken(
  scope: string,
  subject: string,
  now = Date.now(),
  secret = requireEnv('SESSION_SECRET'),
): string {
  const payload = b64url(JSON.stringify({ sc: scope, sub: subject, iat: Math.floor(now / 1000) }));
  return `${payload}.${sign(payload, secret)}`;
}

export function verifyScopedToken(
  scope: string,
  token: string,
  expectedSubject: string,
  ttlSeconds = SCOPED_TOKEN_TTL_SECONDS,
  now = Date.now(),
  secret = requireEnv('SESSION_SECRET'),
): boolean {
  if (!token) return false;
  const parsed = verifySignedPayload(token, secret);
  if (!parsed) return false;
  const { sc, sub, iat } = parsed;
  if (sc !== scope || sub !== expectedSubject || typeof iat !== 'number') return false;
  const age = now / 1000 - iat;
  return age >= -60 && age <= ttlSeconds;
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
  serviceIds: string[];
  role: 'caseworker' | 'lawyer';
  profileRole: UserRole;
  orgId: string | null;
  serviceType: ServiceType | null;
}

/** Dashboard staff: Supabase Auth access token in the Authorization header, authorized via `profiles`. */
export async function requireStaff(req: Request): Promise<StaffMember> {
  const token = bearer(req);
  if (!token) throw new ApiError('unauthorized');
  const supabase = db();
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) throw new ApiError('unauthorized');
  if (staffMfaRequired() && !verifyTwoStep(twoStepFromHeader(req.headers.get('cookie')), data.user.id)) {
    throw new ApiError('forbidden');
  }

  const { data: profile, error: profErr } = await supabase
    .from('profiles')
    .select('id, role, org_id, service_type')
    .eq('id', data.user.id)
    .maybeSingle();
  if (profErr) throw new ApiError('server');
  if (!profile || !isStaffRole(profile.role as UserRole)) throw new ApiError('forbidden');

  let serviceIds: string[] = [];
  if (profile.org_id) {
    const { data: services, error: svcErr } = await supabase
      .from('services')
      .select('id')
      .eq('org_id', profile.org_id);
    if (svcErr) throw new ApiError('server');
    serviceIds = (services ?? []).map((s) => String(s.id));
  }

  const profileRole = profile.role as UserRole;
  const serviceType = (profile.service_type as ServiceType | null) ?? null;
  const role: 'caseworker' | 'lawyer' =
    profileRole === 'provider' && serviceType === 'legal' ? 'lawyer' : 'caseworker';

  return {
    id: String(profile.id),
    serviceId: serviceIds[0] ?? null,
    serviceIds,
    role,
    profileRole,
    orgId: (profile.org_id as string | null) ?? null,
    serviceType,
  };
}
