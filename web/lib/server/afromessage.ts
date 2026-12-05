import 'server-only';
import { env, requireEnv } from './env';

/**
 * AfroMessage SMS + OTP client.
 *
 * ⚠ Endpoint names and parameters follow AfroMessage's commonly used REST API
 * (GET /api/send, /api/challenge, /api/verify with a Bearer token). The public docs
 * page could not be read while writing this, so check them against the API docs in
 * your AfroMessage dashboard before the demo. Everything AfroMessage-specific is in
 * this one file.
 *
 * Phone numbers and message text are never logged.
 */
const BASE = 'https://api.afromessage.com/api';

interface AfroResponse {
  acknowledge?: 'success' | 'error' | string;
  response?: Record<string, unknown> & { errors?: unknown };
}

async function call(path: string, params: Record<string, string>): Promise<AfroResponse | null> {
  const url = new URL(`${BASE}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${requireEnv('AFROMESSAGE_TOKEN')}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as AfroResponse;
  } catch {
    return null;
  }
}

function senderParams(): Record<string, string> {
  const p: Record<string, string> = { from: requireEnv('AFROMESSAGE_IDENTIFIER_ID') };
  const sender = env('AFROMESSAGE_SENDER');
  if (sender) p.sender = sender;
  return p;
}

/** Sends one SMS. Resolves false instead of throwing, so one bad number doesn't stop an alert. */
export async function sendSms(to: string, message: string): Promise<boolean> {
  const res = await call('send', { ...senderParams(), to, message });
  return res?.acknowledge === 'success';
}

export async function sendSmsToAll(numbers: string[], message: string): Promise<number> {
  const results = await Promise.all(numbers.map((n) => sendSms(n, message)));
  return results.filter(Boolean).length;
}

/** AfroMessage generates and sends a 6-digit code (valid `ttlSeconds`). */
export async function sendOtp(to: string, prefixText: string, ttlSeconds = 300): Promise<boolean> {
  const res = await call('challenge', {
    ...senderParams(),
    to,
    len: '6',
    t: '0', // digits only
    ttl: String(ttlSeconds),
    pr: prefixText,
  });
  return res?.acknowledge === 'success';
}

export async function verifyOtp(to: string, code: string): Promise<boolean> {
  const res = await call('verify', { to, code });
  return res?.acknowledge === 'success';
}
