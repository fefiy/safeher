import type { SendOtpResponse } from '@/lib/contract';
import { sendOtp } from '@/lib/server/afromessage';
import { ApiError, clientIp, handler, json, readJson } from '@/lib/server/http';
import { SMS } from '@/lib/server/messages';
import { HOUR, MINUTE, limit } from '@/lib/server/rateLimit';
import { sendOtpBody } from '@/lib/server/schemas';

const TTL_SECONDS = 300;

/** POST /api/auth/otp — AfroMessage sends a 6-digit code. */
export const POST = handler(async (req: Request) => {
  const body = await readJson(req, sendOtpBody);
  limit([
    { key: `otp:phone:${body.phone}`, limit: 3, windowMs: 10 * MINUTE },
    { key: `otp:ip:${clientIp(req)}`, limit: 10, windowMs: HOUR },
  ]);
  const sent = await sendOtp(body.phone, SMS[body.language].otpPrefix, TTL_SECONDS);
  if (!sent) throw new ApiError('upstream');
  return json<SendOtpResponse>({ sent: true, expiresInSeconds: TTL_SECONDS });
});
