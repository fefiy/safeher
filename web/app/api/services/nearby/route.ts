import { z } from 'zod';
import type { NearbyServicesResponse } from '@/lib/contract';
import { check, handler, json } from '@/lib/server/http';
import { mobileCategory, toService, type Row } from '@/lib/server/mappers';
import { db } from '@/lib/server/supabase';

const query = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  category: z.enum(['health', 'legal', 'psychosocial', 'protection']).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

/** GET /api/services/nearby?lat=&lng=&category= — PostGIS nearby_services(), closest first. */
export const GET = handler(async (req: Request) => {
  const params = Object.fromEntries(new URL(req.url).searchParams);
  const q = query.parse(params);
  const max = q.limit ?? 30;
  // Filter after mapping, so "health" also finds one-stop centres and "protection" finds
  // police and shelters (website categories the mobile app does not know).
  const rows = (check(
    await db().rpc('nearby_services', {
      lat: q.lat,
      lng: q.lng,
      category: null,
      max_results: q.category ? 200 : max,
    }),
  ) ?? []) as Row[];
  const matching = q.category ? rows.filter((r) => mobileCategory(r.category) === q.category) : rows;
  return json<NearbyServicesResponse>({ services: matching.slice(0, max).map(toService) });
});
