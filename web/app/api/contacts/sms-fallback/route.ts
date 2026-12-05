import type { Language, SmsFallbackResponse } from '@/lib/contract';
import { sendSms } from '@/lib/server/afromessage';
import { requireUser } from '@/lib/server/auth';
import { check, handler, json, publicBaseUrl, readJson } from '@/lib/server/http';
import type { Row } from '@/lib/server/mappers';
import { SMS } from '@/lib/server/messages';
import { HOUR, limit } from '@/lib/server/rateLimit';
import { smsFallbackBody } from '@/lib/server/schemas';
import { db } from '@/lib/server/supabase';

/**
 * POST /api/contacts/sms-fallback — the phone could not send the "you were added"
 * text to these numbers from her SIM, so send it through AfroMessage. Only her own
 * contacts that have not confirmed yet.
 */
export const POST = handler(async (req: Request) => {
  const userId = requireUser(req);
  const body = await readJson(req, smsFallbackBody);
  limit([{ key: `contactsmsfb:${userId}`, limit: 5, windowMs: HOUR }]);

  const supabase = db();
  const [contacts, user] = await Promise.all([
    supabase.from('trusted_contacts').select('phone, confirmed, confirm_token').eq('user_id', userId),
    supabase.from('users').select('language').eq('id', userId).maybeSingle(),
  ]);
  const language = ((check(user) as Row | null)?.language as Language) ?? 'en';
  const wanted = new Set(body.phones);
  const base = publicBaseUrl(req);
  const targets = ((check(contacts) ?? []) as Row[]).filter((c) => !c.confirmed && wanted.has(String(c.phone)));

  const results = await Promise.all(
    targets.map((c) =>
      sendSms(String(c.phone), SMS[language].contactAdded(`${base}/api/contacts/confirm/${c.confirm_token}`)),
    ),
  );
  return json<SmsFallbackResponse>({ sent: results.filter(Boolean).length });
});
