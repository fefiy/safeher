import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import type { Profile } from '@/lib/types';

export interface SessionInfo {
  userId: string;
  email: string | null;
  profile: Profile | null;
}

/** The logged-in user and their profile, or null when logged out. */
export async function getSession(): Promise<SessionInfo | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: profile } = await supabase
      .from('profiles')
      .select('id, full_name, role, org_id, service_type, language, safe_contact')
      .eq('id', user.id)
      .maybeSingle<Profile>();

    return { userId: user.id, email: user.email ?? null, profile: profile ?? null };
  } catch {
    return null;
  }
}
