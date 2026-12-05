import { getT } from '@/lib/i18n/server';
import { listThread, markThreadRead } from '@/lib/messages';
import { ThreadClient } from './thread-client';

/**
 * A case message thread. referralId null = the survivor <-> case admin thread; a referral
 * id = the case admin <-> organisation thread. Server component: loads the messages the
 * viewer may see (RLS) and marks the other side's messages as read.
 */
export async function Thread({ reportId, referralId }: { reportId: string; referralId: string | null }) {
  const { t, locale } = await getT();
  const s = t.caseAdmin.thread;
  const messages = await listThread(reportId, referralId, {
    you: s.you,
    caseWorker: s.caseWorker,
    survivor: s.survivor,
    organisation: s.organisation,
  });
  if (messages.some((m) => !m.mine && !m.readAt)) await markThreadRead(reportId, referralId);
  return <ThreadClient reportId={reportId} referralId={referralId} messages={messages} t={s} locale={locale} />;
}
