import { notFound } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { getMyCase } from '@/lib/my-cases';
import { CaseView } from './case-view';

export const metadata = { title: 'My case' };
export const dynamic = 'force-dynamic';

export default async function MyCasePage({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const session = await getSession();
  if (!session) notFound();
  const [{ t, locale }, c] = await Promise.all([getT(), getMyCase(session.userId, decodeURIComponent(raw))]);
  if (!c) notFound();
  return <CaseView c={c} t={t} locale={locale} />;
}
