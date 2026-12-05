import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { requireSurvivor } from '@/lib/guards';
import { getT } from '@/lib/i18n/server';
import { getMyQuestion } from '@/lib/legal-questions';

export const metadata = { title: 'My question' };
export const dynamic = 'force-dynamic';

export default async function QuestionPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const session = await requireSurvivor(`/rights/questions/${encodeURIComponent(code)}`);
  const [{ t, locale }, q] = await Promise.all([getT(), getMyQuestion(session.userId, code)]);
  if (!q) notFound();
  const r = t.rights;
  const qt = r.question;
  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(locale === 'en' ? 'en-GB' : locale, { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <Link href="/rights" className="inline-flex items-center gap-1 text-sm font-medium text-ink-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {qt.back}
      </Link>
      <h1 className="mt-4 font-mono text-2xl font-semibold tracking-wider text-ink">{qt.title.replace('{code}', q.code)}</h1>
      <p className="mt-1 text-sm text-ink-muted">
        {qt.asked.replace('{date}', date(q.createdAt))} · {qt.status[q.status]}
      </p>

      <section className="mt-6 rounded-3xl border border-line bg-surface p-5">
        <h2 className="text-sm font-semibold text-ink-muted">{qt.yours}</h2>
        <p className="mt-2 whitespace-pre-line text-ink" lang={q.language}>
          {q.question}
        </p>
      </section>

      {q.status === 'open' ? (
        <p role="status" className="mt-4 rounded-3xl bg-surface-muted p-5 text-ink">
          {qt.waiting}
        </p>
      ) : (
        <section className="mt-4 rounded-3xl bg-lavender-soft/50 p-5">
          <h2 className="font-semibold text-ink">{qt.answer}</h2>
          {q.answeredAt && <p className="text-xs text-ink-muted">{qt.answeredOn.replace('{date}', date(q.answeredAt))}</p>}
          <p className="mt-2 whitespace-pre-line text-ink">{q.lawyerAnswer}</p>
          {q.status === 'referred' && (
            <p className="mt-3 text-sm text-ink">
              {qt.referred}{' '}
              <Link href="/services/legal" className="font-semibold text-brand hover:underline">
                {r.allLegalAid} →
              </Link>
            </p>
          )}
          <p className="mt-3 text-xs text-ink-muted">{r.ask.notAdvice}</p>
        </section>
      )}
    </div>
  );
}
