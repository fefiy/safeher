import { z } from 'zod';
import { ApiError, clientIp, handler, json, readJson } from '@/lib/server/http';
import { HOUR, limit } from '@/lib/server/rateLimit';
import { db } from '@/lib/server/supabase';
import { isValidUsername, normalizeUsername, usernameToEmail } from '@/lib/username';

const body = z.object({
  username: z.string().transform(normalizeUsername).refine(isValidUsername),
  password: z.string().min(8).max(72),
  fullName: z.string().trim().min(1).max(120),
  language: z.enum(['en', 'am', 'om', 'ti']),
  adult: z.literal(true),
});

/**
 * POST /api/auth/register — creates a survivor account from a username and password.
 * No email is asked for or sent; the browser signs in with the password afterwards.
 */
export const POST = handler(async (req: Request) => {
  limit([{ key: `register:ip:${clientIp(req)}`, limit: 10, windowMs: HOUR }]);
  const b = await readJson(req, body);

  const { error } = await db().auth.admin.createUser({
    email: usernameToEmail(b.username),
    password: b.password,
    email_confirm: true,
    user_metadata: { full_name: b.fullName, language: b.language, username: b.username },
  });
  if (error) {
    const msg = error.message.toLowerCase();
    if (error.code === 'weak_password' || msg.includes('password')) throw new ApiError('invalid');
    if (
      error.code === 'email_exists' ||
      error.code === 'user_already_exists' ||
      msg.includes('already')
    ) {
      throw new ApiError('conflict');
    }
    throw new ApiError('upstream');
  }
  return json({ ok: true }, 201);
});
