import type { Language, PhoneSms, SaveContactsResponse } from '@/lib/contract';
import { sendSms } from '@/lib/server/afromessage';
import { requireUser } from '@/lib/server/auth';
import { ApiError, check, handler, json, publicBaseUrl, readJson } from '@/lib/server/http';
import { toContact, type Row } from '@/lib/server/mappers';
import { SMS } from '@/lib/server/messages';
import { HOUR, limit } from '@/lib/server/rateLimit';
import { saveContactsBody } from '@/lib/server/schemas';
import { db } from '@/lib/server/supabase';

/**
 * POST /api/contacts — replaces her 1–3 trusted contacts. New numbers get an SMS with
 * a link to confirm (GET /api/contacts/confirm/:token). Unchanged contacts keep their
 * confirmed state and are not texted again.
 *
 * With smsFromPhone the phone sends those texts itself from her SIM (AfroMessage can
 * only reach approved numbers during its beta), so they come back in `confirmSms`;
 * numbers the phone could not text go to POST /api/contacts/sms-fallback.
 */
export const POST = handler(async (req: Request) => {
  const userId = requireUser(req);
  const body = await readJson(req, saveContactsBody);
  if (body.userId !== userId) throw new ApiError('forbidden');
  limit([{ key: `contacts:${userId}`, limit: 10, windowMs: HOUR }]);

  const orders = body.contacts.map((c) => c.order);
  if (new Set(orders).size !== orders.length) throw new ApiError('invalid');

  const supabase = db();
  const user = check(await supabase.from('users').select('language').eq('id', userId).maybeSingle()) as Row | null;
  if (!user) throw new ApiError('not_found');
  const language = user.language as Language;

  const existing = (check(
    await supabase.from('trusted_contacts').select('id, phone, confirmed').eq('user_id', userId),
  ) ?? []) as Row[];
  const confirmedPhones = new Set(existing.filter((c) => c.confirmed).map((c) => String(c.phone)));
  const knownPhones = new Set(existing.map((c) => String(c.phone)));

  check(await supabase.from('trusted_contacts').delete().eq('user_id', userId));
  const rows = (check(
    await supabase
      .from('trusted_contacts')
      .insert(
        body.contacts.map((c) => ({
          user_id: userId,
          name: c.name,
          phone: c.phone,
          order: c.order,
          confirmed: confirmedPhones.has(c.phone),
        })),
      )
      .select('id, user_id, name, phone, order, confirmed, confirm_token'),
  ) ?? []) as Row[];

  const base = publicBaseUrl(req);
  const fresh = rows.filter((r) => !knownPhones.has(String(r.phone)));
  const confirmUrl = (r: Row) => `${base}/api/contacts/confirm/${r.confirm_token}`;
  let confirmSms: PhoneSms[] | undefined;
  if (body.smsFromPhone) {
    confirmSms = fresh.map((r) => ({
      phone: String(r.phone),
      text: SMS[language].contactAddedFromPhone(confirmUrl(r)),
    }));
  } else {
    await Promise.all(fresh.map((r) => sendSms(String(r.phone), SMS[language].contactAdded(confirmUrl(r)))));
  }

  return json<SaveContactsResponse>({
    contacts: rows.sort((a, b) => Number(a.order) - Number(b.order)).map(toContact),
    ...(confirmSms ? { confirmSms } : {}),
  });
});
