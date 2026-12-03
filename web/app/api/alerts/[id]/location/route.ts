import type { AlertLocationResponse } from '@/lib/contract';
import { ownAlert } from '@/lib/server/alerts';
import { requireUser } from '@/lib/server/auth';
import { ApiError, check, handler, json, readJson, type Ctx } from '@/lib/server/http';
import type { Row } from '@/lib/server/mappers';
import { MINUTE, limit } from '@/lib/server/rateLimit';
import { alertLocationBody } from '@/lib/server/schemas';
import { db } from '@/lib/server/supabase';

/** POST /api/alerts/:id/location — every 30 s during an active alert. */
export const POST = handler(async (req: Request, ctx: Ctx<{ id: string }>) => {
  const userId = requireUser(req);
  const { id } = await ctx.params;
  const body = await readJson(req, alertLocationBody);
  limit([{ key: `alertloc:${id}`, limit: 20, windowMs: MINUTE }]);
  const alert = await ownAlert(userId, id);
  if (alert.status !== 'active') throw new ApiError('conflict');

  const row = check(
    await db()
      .from('alert_locations')
      .insert({
        alert_id: id,
        lat: body.location.lat,
        lng: body.location.lng,
        ...(body.recordedAt ? { recorded_at: body.recordedAt } : {}),
      })
      .select('id')
      .single(),
  ) as Row;
  return json<AlertLocationResponse>({ ok: true, locationId: String(row.id) }, 201);
});
