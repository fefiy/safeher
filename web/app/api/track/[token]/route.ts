import { demoTrail, DEMO_TRACKING_TOKEN } from '@/lib/dashboard/demo';
import { env } from '@/lib/server/env';
import { ApiError, check, clientIp, handler, json, type Ctx } from '@/lib/server/http';
import type { Row } from '@/lib/server/mappers';
import { HOUR, limit } from '@/lib/server/rateLimit';
import { db } from '@/lib/server/supabase';

export interface TrackResponse {
  status: 'active' | 'safe';
  startedAt?: string;
  points?: Array<{ lat: number; lng: number; at: string }>;
}

/**
 * GET /api/track/:token — data for the public tracking page /t/[token].
 * Only her location trail while the alert is active. Never her name, phone or reports.
 * Once she is safe it answers only {status: "safe"}: the link stops showing anything.
 */
export const GET = handler(async (req: Request, ctx: Ctx<{ token: string }>) => {
  limit([{ key: `track:ip:${clientIp(req)}`, limit: 600, windowMs: HOUR }]);
  const { token } = await ctx.params;

  if (token === DEMO_TRACKING_TOKEN && env('DASHBOARD_DEMO') === 'true') {
    return json<TrackResponse>({ status: 'active', startedAt: new Date(Date.now() - 12 * 60_000).toISOString(), points: demoTrail() });
  }
  if (!/^[a-f0-9]{48}$/.test(token)) throw new ApiError('not_found');

  const supabase = db();
  const alert = check(
    await supabase.from('alerts').select('id, status, started_at').eq('tracking_token', token).maybeSingle(),
  ) as Row | null;
  if (!alert) throw new ApiError('not_found');
  if (alert.status !== 'active') return json<TrackResponse>({ status: 'safe' });

  const rows = (check(
    await supabase
      .from('alert_locations')
      .select('lat, lng, recorded_at')
      .eq('alert_id', alert.id)
      .order('recorded_at', { ascending: false })
      .limit(120),
  ) ?? []) as Row[];
  return json<TrackResponse>({
    status: 'active',
    startedAt: String(alert.started_at),
    points: rows.reverse().map((r) => ({ lat: Number(r.lat), lng: Number(r.lng), at: String(r.recorded_at) })),
  });
});
