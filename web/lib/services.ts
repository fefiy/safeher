import { cache } from 'react';
import { createAdminClient } from '@/lib/supabase/server';
import type { Language, PublicService, ServiceType } from '@/lib/types';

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
  };
}

/**
 * The public service directory. Read on the server only: active services and public
 * columns. Uses select('*') so it works before and after the website migrations.
 */
export const getServices = cache(async (): Promise<PublicService[]> => {
  try {
    const { data, error } = await createAdminClient()
      .from('services')
      .select('*')
      .eq('active', true)
      .order('name');
    if (error || !data) return [];
    return data.map(toService);
  } catch {
    return [];
  }
});

export async function getService(id: string): Promise<PublicService | null> {
  const all = await getServices();
  return all.find((s) => s.id === id || s.slug === id) ?? null;
}
