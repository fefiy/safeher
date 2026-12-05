import Link from 'next/link';
import { ChevronRight, Plus } from 'lucide-react';
import { getSession } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { listMyQuestions } from '@/lib/legal-questions';
import { listMyCases } from '@/lib/my-cases';
import { cn } from '@/lib/utils';
import { PRIORITY_BADGE } from '@/components/cases/badges';
import { LinkCaseForm } from './link-case-form';

export const metadata = { title: 'My cases' };
export const dynamic = 'force-dynamic';

export default async function MyCasesPage() {
  const [{ t, locale }, session] = await Promise.all([getT(), getSession()]);
  const m = t.myCases;
  const [cases, questions] = session
    ? await Promise.all([listMyCases(session.userId), listMyQuestions(session.userId)])
    : [[], []];
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale === 'en' ? 'en-GB' : locale, { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-ink">{m.title}</h1>
          <p className="mt-2 text-ink-muted">{m.lead}</p>
        </div>
        <Link href="/referral/new" className="inline-flex h-11 items-center gap-1.5 rounded-2xl bg-brand px-4 font-semibold text-brand-fg hover:opacity-90">
          <Plus className="h-4 w-4" aria-hidden="true" />
          {m.newCase}
        </Link>
      </div>

      {cases.length === 0 ? (
        <p className="mt-8 rounded-3xl border border-dashed border-line bg-surface p-8 text-center text-ink-muted">{m.empty}</p>
      ) : (
        <ul className="mt-8 space-y-3">
          {cases.map((c) => {
            const active = c.needs.filter((n) => !['closed', 'declined', 'completed'].includes(n.status));
            return (
              <li key={c.id}>
                <Link
                  href={`/my-cases/${encodeURIComponent(c.code)}`}
                  className="flex items-center justify-between gap-4 rounded-3xl border border-line bg-surface p-5 transition-colors hover:bg-surface-muted"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold tracking-wider text-ink">{c.code}</span>
                      {!c.closed && (
                        <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', PRIORITY_BADGE[c.priority])}>
                          {m.priority[c.priority]}
                        </span>
                      )}
                      <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', c.closed ? 'bg-surface-muted text-ink-muted' : 'bg-lavender-soft text-ink')}>
                        {c.closed ? m.closed : m.open}
                      </span>
                      {c.unread > 0 && (
                        <span className="rounded-full bg-brand px-2.5 py-0.5 text-xs font-semibold text-brand-fg">
                          {t.caseAdmin.survivor.unread.replace('{n}', String(c.unread))}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-ink-muted">
                      {m.opened.replace('{date}', date(c.createdAt))} · {m.needsCount.replace('{n}', String(active.length))}
                    </p>
                    {active.length > 0 && (
                      <p className="mt-1 truncate text-sm text-ink">
                        {active
                          .map((n) => (n.need ? t.referral.needs.options[n.need as keyof typeof t.referral.needs.options]?.label : null))
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-ink-muted" aria-label={m.view} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {questions.length > 0 && (
        <section aria-labelledby="my-questions" className="mt-10">
          <h2 id="my-questions" className="text-xl font-semibold text-ink">
            {t.rights.myQuestions}
          </h2>
          <ul className="mt-3 space-y-2">
            {questions.map((q) => (
              <li key={q.id}>
                <Link
                  href={`/rights/questions/${q.code}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 hover:bg-surface-muted"
                >
                  <span className="min-w-0">
                    <span className="font-mono text-sm font-semibold text-ink">{q.code}</span>
                    <span className="mt-0.5 block text-sm text-ink-muted">
                      {date(q.createdAt)} · {t.rights.question.status[q.status]}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <LinkCaseForm t={m.link} />
    </div>
  );
}
