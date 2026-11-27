import bcrypt from 'bcryptjs';
import type { VerifyOtpResponse } from '@/lib/contract';
import { verifyOtp } from '@/lib/server/afromessage';
import { issueToken } from '@/lib/server/auth';
import { ApiError, check, clientIp, handler, json, readJson } from '@/lib/server/http';
import { toUser, type Row } from '@/lib/server/mappers';
import { MINUTE, limit } from '@/lib/server/rateLimit';
import { verifyOtpBody } from '@/lib/server/schemas';
import { db } from '@/lib/server/supabase';

/**
 * POST /api/auth/verify — checks the SMS code, creates or updates the user with the
 * SOS PIN (bcrypt), and returns an app session token.
 */
export const POST = handler(async (req: Request) => {
  const body = await readJson(req, verifyOtpBody);
  limit([
    { key: `verify:phone:${body.phone}`, limit: 5, windowMs: 10 * MINUTE },
    { key: `verify:ip:${clientIp(req)}`, limit: 20, windowMs: 10 * MINUTE },
  ]);
  if (!(await verifyOtp(body.phone, body.code))) {
    throw new ApiError('invalid');
  }
  const pinHash = await bcrypt.hash(body.pin, 10);
  const row = check(
    await db()
      .from('users')
      .upsert(
        { phone: body.phone, language: body.language, pin_hash: pinHash, ...(body.name ? { name: body.name } : {}) },
        { onConflict: 'phone' },
      )
      .select('id, phone, name, language, created_at')
      .single(),
  ) as Row;
  const user = toUser(row);
  return json<VerifyOtpResponse>({ user, token: issueToken(user.id) });
});
