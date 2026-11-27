import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { requireEnv } from './env';

let admin: SupabaseClient | null = null;

/** Service-role client. Bypasses RLS — use only in route handlers, never ship to a client. */
export function db(): SupabaseClient {
  if (!admin) {
    admin = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return admin;
}

export const EVIDENCE_BUCKET = 'evidence';

/** Short-lived link for the dashboard to play audio / show photos. */
export async function signedEvidenceUrl(path: string, seconds = 300): Promise<string | null> {
  const { data } = await db().storage.from(EVIDENCE_BUCKET).createSignedUrl(path, seconds);
  return data?.signedUrl ?? null;
}
