import 'server-only';
import type { Language } from '@/lib/contract';
import { ApiError, check } from './http';
import type { Row } from './mappers';
import { db } from './supabase';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Loads an alert that belongs to this user, or 404 (never reveals other users' alerts). */
export async function ownAlert(userId: string, alertId: string): Promise<Row> {
  if (!UUID.test(alertId)) throw new ApiError('not_found');
  const row = check(
    await db()
      .from('alerts')
      .select('id, user_id, trigger, status, tracking_token, started_at, ended_at')
      .eq('id', alertId)
      .maybeSingle(),
  ) as Row | null;
  if (!row || row.user_id !== userId) throw new ApiError('not_found');
  return row;
}

export async function contactPhonesAndLanguage(userId: string): Promise<{ phones: string[]; language: Language }> {
  const supabase = db();
  const [contacts, user] = await Promise.all([
    supabase.from('trusted_contacts').select('phone, order').eq('user_id', userId).order('order'),
    supabase.from('users').select('language').eq('id', userId).maybeSingle(),
  ]);
  const phones = ((check(contacts) ?? []) as Row[]).map((c) => String(c.phone));
  const language = ((check(user) as Row | null)?.language as Language) ?? 'en';
  return { phones, language };
}
