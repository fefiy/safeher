import type { SmsFallbackResponse } from '@/lib/contract';
import { contactPhonesAndLanguage, ownAlert } from '@/lib/server/alerts';
import { sendSmsToAll } from '@/lib/server/afromessage';
import { requireUser } from '@/lib/server/auth';
import { handler, json, publicBaseUrl, readJson, type Ctx } from '@/lib/server/http';
import { SMS } from '@/lib/server/messages';
import { HOUR, limit } from '@/lib/server/rateLimit';
import { smsFallbackBody } from '@/lib/server/schemas';

/**
 * POST /api/alerts/:id/sms-fallback — the phone could not text the tracking link to
 * these numbers from her SIM (no airtime, no signal, no SMS permission), so send it
 * through AfroMessage. Only her own contacts, only while the alert is active.
 */
export const POST = handler(async (req: Request, ctx: Ctx<{ id: string }>) => {
  const userId = requireUser(req);
  const { id } = await ctx.params;
  const body = await readJson(req, smsFallbackBody);
  limit([{ key: `alertsmsfb:${id}`, limit: 5, windowMs: HOUR }]);

  const alert = await ownAlert(userId, id);
  if (alert.status !== 'active') return json<SmsFallbackResponse>({ sent: 0 });

  const { phones, language } = await contactPhonesAndLanguage(userId);
  const wanted = new Set(body.phones);
  const trackingUrl = `${publicBaseUrl(req)}/t/${alert.tracking_token}`;
  const sent = await sendSmsToAll(phones.filter((p) => wanted.has(p)), SMS[language].alert(trackingUrl));
  return json<SmsFallbackResponse>({ sent });
});
