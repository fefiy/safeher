'use server';

import { revalidatePath } from 'next/cache';
import { sendMessage, type SendResult } from '@/lib/messages';

/**
 * Posts to a case thread. Who may use which thread is decided by the case_messages RLS
 * policies (survivor: her own survivor thread; case admin: all; organisation staff:
 * their own referrals' threads), so one action serves every page.
 */
export async function postMessage(reportId: string, referralId: string | null, body: string): Promise<SendResult> {
  const uuid = /^[0-9a-f-]{36}$/i;
  if (!uuid.test(reportId) || (referralId !== null && !uuid.test(referralId))) return { ok: false, error: 'invalid' };
  const res = await sendMessage(reportId, referralId, body);
  if (res.ok) {
    revalidatePath('/portal', 'layout');
    revalidatePath('/my-cases', 'layout');
    revalidatePath('/org', 'layout');
  }
  return res;
}
