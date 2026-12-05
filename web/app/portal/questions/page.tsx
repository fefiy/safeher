import { redirect } from 'next/navigation';
import { requireStaff } from '@/lib/guards';
import { getT } from '@/lib/i18n/server';
import { isLawyer, listQuestionsForLawyer } from '@/lib/legal-questions';
import { LANGUAGES } from '@/lib/i18n/dictionaries';
import { AnswerForm, QuestionsRealtime } from './answer-form';

export const metadata = { title: 'Legal questions' };
export const dynamic = 'force-dynamic';

export default async function LawyerInboxPage() {
  const session = await requireStaff(undefined, '/portal/questions');
  if (!isLawyer(session.profile)) redirect('/portal');
  const [{ t, locale }, { open, done }] = await Promise.all([getT(), listQuestionsForLawyer()]);
  const l = t.lawyerInbox;
  const langName = (code: string) => LANGUAGES.find((x) => x.code === code)?.label ?? code;
  const date = (iso: string) =>
    new Date(iso).toLocaleString(locale === 'en' ? 'en-GB' : locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <div>
      <QuestionsRealtime />
      <h1 className="text-2xl font-semibold text-ink">{l.title}</h1>
      <p className="mt-1 max-w-3xl text-sm text-ink-muted">{l.lead}</p>

      <h2 className="mt-6 text-lg font-semibold text-ink">
        {l.open} ({open.length})
      </h2>
      {open.length === 0 ? (
        <p className="mt-2 rounded-3xl border border-dashed border-line bg-surface p-6 text-center text-ink-muted">{l.empty}</p>
      ) : (
        <ul className="mt-3 space-y-4">
          {open.map((q) => (
            <li key={q.id} className="rounded-3xl border border-line bg-surface p-5">
              <p className="flex flex-wrap gap-x-3 text-xs text-ink-muted">
                <span className="font-mono font-semibold text-ink">{q.code}</span>
                <span>{l.asked.replace('{date}', date(q.createdAt))}</span>
                <span>
                  {l.language}: {langName(q.language)}
                </span>
              </p>
              <p className="mt-2 whitespace-pre-line text-ink" lang={q.language}>
                {q.question}
              </p>
              {q.aiAnswer && (
                <details className="mt-3 rounded-2xl bg-surface-muted p-3 text-sm">
                  <summary className="cursor-pointer font-medium text-ink">{l.aiDraft}</summary>
                  <p className="mt-2 whitespace-pre-line text-ink-muted">{q.aiAnswer}</p>
                </details>
              )}
              <AnswerForm id={q.id} lang={q.language} t={l} />
            </li>
          ))}
        </ul>
      )}

      {done.length > 0 && (
        <>
          <h2 className="mt-8 text-lg font-semibold text-ink">{l.answered}</h2>
          <ul className="mt-3 space-y-2">
            {done.map((q) => (
              <li key={q.id} className="rounded-2xl border border-line bg-surface p-4 text-sm">
                <p className="flex flex-wrap gap-x-3 text-xs text-ink-muted">
                  <span className="font-mono font-semibold text-ink">{q.code}</span>
                  {q.answeredAt && <span>{date(q.answeredAt)}</span>}
                  <span>{t.rights.question.status[q.status]}</span>
                </p>
                <p className="mt-1 line-clamp-2 text-ink" lang={q.language}>
                  {q.question}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
