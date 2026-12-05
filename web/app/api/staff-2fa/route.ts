import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth';
import { staffMfaRequired } from '@/lib/mfa';
import { requireEnv } from '@/lib/server/env';
import { ApiError, handler, json, readJson } from '@/lib/server/http';
import { MINUTE, limit } from '@/lib/server/rateLimit';
import {
  DEV_CODE,
  TWO_STEP_COOKIE,
  devCodeAllowed,
  issueTwoStep,
  twoStepCookieOptions,
  twoStepFromHeader,
  verifyTwoStep,
} from '@/lib/server/staff-2fa';
import { db } from '@/lib/server/supabase';
import { isStaffRole } from '@/lib/types';

/**
 * Staff two-step sign-in with an emailed code.
 *   GET                      → { required, verified }
 *   POST { action: 'send' }  → emails a 6-digit code (Supabase Auth email OTP) to the staff
 *                              member's own address
 *   POST { action: 'verify', code } → sets the signed two-step cookie
 *   DELETE                   → clears it (log out)
 * Works with the website's cookie session and with the dashboard's bearer token.
 */

/** A one-off Supabase client that never stores a session. */
function anonClient() {
  return createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_ANON_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

async function currentStaff(req: Request): Promise<{ id: string; email: string }> {
  const auth = req.headers.get('authorization');
  let id: string | null = null;
  let email: string | null = null;
  let staff = false;

  if (auth?.startsWith('Bearer ')) {
    const { data } = await db().auth.getUser(auth.slice(7).trim());
    if (data.user) {
      id = data.user.id;
      email = data.user.email ?? null;
    }
  } else {
    const session = await getSession();
    if (session) {
      id = session.userId;
      email = session.email;
      staff = isStaffRole(session.profile?.role);
    }
  }
  if (!id || !email) throw new ApiError('unauthorized');
  if (!staff) {
    // Website staff have a staff role in profiles; dashboard staff have a row in `staff`.
    const [{ data: profile }, { data: row }] = await Promise.all([
      db().from('profiles').select('role').eq('id', id).maybeSingle(),
      db().from('staff').select('id').eq('id', id).maybeSingle(),
    ]);
    staff = isStaffRole(profile?.role) || !!row;
  }
  if (!staff) throw new ApiError('forbidden');
  return { id, email };
}

export const GET = handler(async (req: Request) => {
  const user = await currentStaff(req);
  const required = staffMfaRequired();
  const verified = !required || verifyTwoStep(twoStepFromHeader(req.headers.get('cookie')), user.id);
  return json({ required, verified });
});

const bodySchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('send') }),
  z.object({ action: z.literal('verify'), code: z.string().regex(/^\d{6}$/) }),
]);

export const POST = handler(async (req: Request) => {
  const user = await currentStaff(req);
  const body = await readJson(req, bodySchema);
  const dev = devCodeAllowed();

  if (body.action === 'send') {
    limit([{ key: `2fa-send:${user.id}`, limit: 5, windowMs: 10 * MINUTE }]);
    // Seeded test accounts use the reserved .test domain: no mailbox exists, so sending
    // would only bounce. They pass with the development code (never in production).
    if (/\.test$/i.test(user.email)) return json({ ok: true, dev });
    const { error } = await anonClient().auth.signInWithOtp({
      email: user.email,
      options: { shouldCreateUser: false },
    });
    // In development the email may not arrive (rate limits, no SMTP); 000000 still works.
    if (error && !dev) {
      if (error.status === 429) throw new ApiError('rate_limited', 60);
      throw new ApiError('upstream');
    }
    return json({ ok: true, dev });
  }

  limit([{ key: `2fa-verify:${user.id}`, limit: 8, windowMs: 10 * MINUTE }]);
  let ok = dev && body.code === DEV_CODE;
  if (!ok) {
    const client = anonClient();
    const { data, error } = await client.auth.verifyOtp({ email: user.email, token: body.code, type: 'email' });
    ok = !error && !!data.user && data.user.id === user.id;
    // verifyOtp opens a second login session; we only needed the proof, so close it.
    if (data.session) await client.auth.signOut({ scope: 'local' }).catch(() => undefined);
  }
  if (!ok) throw new ApiError('invalid');

  const res = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  res.cookies.set(TWO_STEP_COOKIE, issueTwoStep(user.id), twoStepCookieOptions);
  return res;
});

export const DELETE = handler(async () => {
  const res = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  res.cookies.set(TWO_STEP_COOKIE, '', { ...twoStepCookieOptions, maxAge: 0 });
  return res;
});
