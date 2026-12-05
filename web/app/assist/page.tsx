import { getSession } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { AssistChat } from './assist-chat';

export const metadata = { title: 'Assistant' };

export default async function AssistPage() {
  const [{ t, locale }, session] = await Promise.all([getT(), getSession()]);
  return <AssistChat t={t.assist} tv={t.voice} locale={locale} loggedIn={!!session} quickExitLabel={t.quickExit.label} />;
}
