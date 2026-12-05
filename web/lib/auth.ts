import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { cookies } from 'next/headers';
import { TWO_STEP_COOKIE, verifyTwoStep } from '@/lib/server/staff-2fa';
import type { Profile } from '@/lib/types';

export interface SessionInfo {
  userId: string;
  email: string | null;
  profile: Profile | null;
  /** Staff: entered the emailed code (signed cookie) for this user. */
  twoStep: boolean;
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

    const twoStep = verifyTwoStep((await cookies()).get(TWO_STEP_COOKIE)?.value, user.id);

    return { userId: user.id, email: user.email ?? null, profile: profile ?? null, twoStep };
  } catch {
    return null;
  }
}
