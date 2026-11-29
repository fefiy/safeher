import type { CreateAlertResponse } from '@/lib/contract';
import { contactPhonesAndLanguage } from '@/lib/server/alerts';
import { sendSmsToAll } from '@/lib/server/afromessage';
import { requireUser } from '@/lib/server/auth';
import { ApiError, check, handler, json, publicBaseUrl, readJson } from '@/lib/server/http';
import { toAlert, type Row } from '@/lib/server/mappers';
import { SMS } from '@/lib/server/messages';
import { HOUR, limit } from '@/lib/server/rateLimit';
import { createAlertBody } from '@/lib/server/schemas';
import { db } from '@/lib/server/supabase';

/**
 * POST /api/alerts — called by the phone's SOS service. Creates the alert (or returns
 * her alert that is already active), saves the first location and texts every
 * contact the live-tracking link /t/[token] through AfroMessage — unless smsFromPhone:
 * then the phone texts the link from her SIM and reports failures to
 * POST /api/alerts/:id/sms-fallback.
 */
export const POST = handler(async (req: Request) => {
  const userId = requireUser(req);
  const body = await readJson(req, createAlertBody);
  if (body.userId !== userId) throw new ApiError('forbidden');
  limit([{ key: `alerts:${userId}`, limit: 10, windowMs: HOUR }]);

  const supabase = db();
  const base = publicBaseUrl(req);

  // The phone retries when offline: never create a second active alert.
  const active = check(
    await supabase
      .from('alerts')
      .select('id, user_id, trigger, status, tracking_token, started_at, ended_at')
      .eq('user_id', userId)
      .eq('status', 'active')
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ) as Row | null;
  if (active) {
    const alert = toAlert(active);
    return json<CreateAlertResponse>({ alert, trackingUrl: `${base}/t/${alert.trackingToken}`, smsDispatched: 0 });
  }

  const row = check(
    await supabase
      .from('alerts')
      .insert({ user_id: userId, trigger: body.trigger })
      .select('id, user_id, trigger, status, tracking_token, started_at, ended_at')
      .single(),
  ) as Row;
  const alert = toAlert(row);

  if (body.location) {
    check(await supabase.from('alert_locations').insert({ alert_id: alert.id, ...body.location }));
  }

  const trackingUrl = `${base}/t/${alert.trackingToken}`;
  let smsDispatched = 0;
  if (!body.smsFromPhone) {
    const { phones, language } = await contactPhonesAndLanguage(userId);
    smsDispatched = await sendSmsToAll(phones, SMS[language].alert(trackingUrl));
  }

  return json<CreateAlertResponse>({ alert, trackingUrl, smsDispatched }, 201);
});
