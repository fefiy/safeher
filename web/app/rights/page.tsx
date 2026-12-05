import Link from 'next/link';
import { BookOpen, ChevronRight } from 'lucide-react';
import { getSession } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { listMyQuestions } from '@/lib/legal-questions';
import { rightsContent } from '@/lib/rights-i18n';
import { isStaffRole } from '@/lib/types';
import { cn } from '@/lib/utils';
import { AskRights } from './ask-rights';

export const metadata = { title: 'Know your rights' };
export const dynamic = 'force-dynamic';

const STATUS_BADGE = { open: 'bg-amber-100 text-amber-900', answered: 'bg-emerald-100 text-emerald-900', referred: 'bg-lavender-soft text-ink' };

export default async function RightsPage() {
  const [{ t, locale }, session] = await Promise.all([getT(), getSession()]);
  const r = t.rights;
  const { topics, articles } = rightsContent(locale);
  const survivor = !!session && !isStaffRole(session.profile?.role);
  const questions = survivor ? await listMyQuestions(session.userId) : [];

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">{r.title}</h1>
      <p className="mt-2 max-w-2xl text-ink-muted">{r.lead}</p>
      <p className="mt-3 inline-block rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-100">
        {r.draftNote}
      </p>

      <div className="mt-8">
        <AskRights t={r} ta={t.assist} tv={t.voice} locale={locale} loggedIn={survivor} quickExitLabel={t.quickExit.label} />
      </div>

      {questions.length > 0 && (
        <section aria-labelledby="my-q" className="mt-8">
          <h2 id="my-q" className="text-xl font-semibold text-ink">{r.myQuestions}</h2>
          <ul className="mt-3 space-y-2">
            {questions.map((q) => (
              <li key={q.id}>
                <Link
                  href={`/rights/questions/${q.code}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 hover:bg-surface-muted"
                >
                  <span className="min-w-0">
                    <span className="font-mono text-sm font-semibold text-ink">{q.code}</span>
                    <span className="mt-0.5 block truncate text-sm text-ink-muted">{q.question}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', STATUS_BADGE[q.status])}>
                      {r.question.status[q.status]}
                    </span>
                    <ChevronRight className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="topics" className="mt-10">
        <h2 id="topics" className="text-xl font-semibold text-ink">{r.topicsTitle}</h2>
        <div className="mt-3 space-y-3">
          {topics.map((topic) => (
            <details key={topic.id} id={topic.id} className="group rounded-3xl border border-line bg-surface p-5 open:bg-surface">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-lg font-semibold text-ink">
                {topic.title}
                <ChevronRight className="h-5 w-5 shrink-0 text-ink-muted transition-transform group-open:rotate-90" aria-hidden="true" />
              </summary>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-ink">
                {topic.points.map((p) => (
                  <li key={p} lang={locale}>{p}</li>
                ))}
              </ul>
              {topic.articleIds.length > 0 && (
                <div className="mt-4 rounded-2xl bg-surface-muted p-4">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                    <BookOpen className="h-4 w-4" aria-hidden="true" />
                    {r.lawTitle}
                  </p>
                  <dl className="mt-2 space-y-2 text-sm">
                    {topic.articleIds.map((id) => {
                      const a = articles.get(id)!;
                      return (
                        <div key={id}>
                          <dt className="font-medium text-ink">
                            {a.law}, {a.article} — {a.title}
                          </dt>
                          <dd className="text-ink-muted">{a.summary}</dd>
                        </div>
                      );
                    })}
                  </dl>
                </div>
              )}
            </details>
          ))}
        </div>
      </section>

      <p className="mt-8 text-sm text-ink-muted">
        <Link href="/services/legal" className="font-semibold text-brand hover:underline">
          {r.allLegalAid} →
        </Link>
      </p>
    </div>
  );
}
