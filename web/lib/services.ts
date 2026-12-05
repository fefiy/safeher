import { cache } from 'react';
import { createAdminClient } from '@/lib/supabase/server';
import type { Language, PublicService, ReviewStatus, ServiceType } from '@/lib/types';

type Row = Record<string, unknown>;

function toService(row: Row): PublicService {
  const str = (k: string) => (typeof row[k] === 'string' && row[k] ? (row[k] as string) : null);
  const num = (k: string) => (typeof row[k] === 'number' ? (row[k] as number) : null);
  const hours = str('hours');
  const slug = str('slug');
  // Before the website migrations the database has no one_stop category, so the seed stores
  // One-Stop Centres as health; their slug still says what they are.
  const category =
    row.category === 'health' && slug?.endsWith('-one-stop-center') ? 'one_stop' : (row.category as ServiceType);
  return {
    id: String(row.id),
    slug,
    name: String(row.name ?? ''),
    category,
    description: str('description'),
    address: str('address'),
    phone: str('phone'),
    hours,
    open24h: row.open_24h === true || /24\s*(h|hours|\/7)/i.test(hours ?? ''),
    languages: Array.isArray(row.languages) ? (row.languages as Language[]) : [],
    lat: num('lat'),
    lng: num('lng'),
    lastVerifiedAt: str('last_verified_at'),
    orgId: str('org_id'),
    // Before the redesign migration there is no review_status: every row counts as approved.
    reviewStatus: (str('review_status') as ReviewStatus | null) ?? 'approved',
  };
}

/** Ids of organisations that are not verified (pending or suspended). */
async function unverifiedOrgIds(db: ReturnType<typeof createAdminClient>): Promise<Set<string>> {
  const { data, error } = await db.from('organizations').select('id, status').neq('status', 'verified');
  // Before the website or redesign migrations there is no table or status column: hide nothing.
  if (error || !data) return new Set();
  return new Set(data.map((o) => String(o.id)));
}

/**
 * The public service directory. Read on the server only: active, approved services of a
 * verified organisation (or of none, for the mobile app's older rows). Uses select('*') so
 * it works before and after the website migrations.
 */
export const getServices = cache(async (): Promise<PublicService[]> => {
  try {
    const db = createAdminClient();
    const [{ data, error }, hidden] = await Promise.all([
      db.from('services').select('*').eq('active', true).order('name'),
      unverifiedOrgIds(db),
    ]);
    if (error || !data) return [];
    return data
      .map(toService)
      .filter((s) => s.reviewStatus === 'approved' && !(s.orgId && hidden.has(s.orgId)));
  } catch {
    return [];
  }
});

export async function getService(id: string): Promise<PublicService | null> {
  const all = await getServices();
  return all.find((s) => s.id === id || s.slug === id) ?? null;
}
