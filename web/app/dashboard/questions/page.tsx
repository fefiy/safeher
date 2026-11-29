'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, Loader2, MessageSquareText, RefreshCw, Scale, Send, Share2 } from 'lucide-react';
import { timeAgo } from '@/components/dashboard/labels';
import type { Language, LegalQuestion } from '@/lib/contract';
import { source } from '@/lib/dashboard/source';
import { cn } from '@/lib/utils';

type Filter = 'open' | 'done' | 'all';

const LANGUAGE_LABEL: Record<Language, string> = { en: 'English', am: 'Amharic', om: 'Afaan Oromo', ti: 'Tigrinya' };

const STATUS_STYLE: Record<LegalQuestion['status'], { label: string; className: string }> = {
  open: { label: 'Waiting', className: 'bg-peach-soft text-ink' },
  answered: { label: 'Answered', className: 'bg-mint-soft text-ink' },
  referred: { label: 'Referred', className: 'bg-lavender-soft text-ink' },
};

/**
 * Lawyers' inbox for anonymous "Ask a lawyer" questions (SPEC M7). There is no name
 * or phone number behind a question: she reads the answer in the app with her code.
 */
export default function QuestionsPage() {
  const [items, setItems] = useState<LegalQuestion[] | null>(null);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState<Filter>('open');

  const load = useCallback(async () => {
    try {
      setItems(await source.questions());
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    source.questions().then(
      (v) => alive && setItems(v),
      () => alive && setError(true),
    );
    return () => {
      alive = false;
    };
  }, []);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { open: 0, done: 0, all: 0 };
    for (const q of items ?? []) {
      c.all += 1;
      c[q.status === 'open' ? 'open' : 'done'] += 1;
    }
    return c;
  }, [items]);

  const shown = useMemo(
    () =>
      (items ?? [])
        .filter((q) => filter === 'all' || (filter === 'open' ? q.status === 'open' : q.status !== 'open'))
        // Oldest waiting question first; answered ones newest first.
        .sort((a, b) =>
          filter === 'open' ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt),
        ),
    [items, filter],
  );

  const replace = (q: LegalQuestion) => setItems((prev) => (prev ?? []).map((x) => (x.id === q.id ? q : x)));

  const tabs: Array<{ id: Filter; label: string }> = [
    { id: 'open', label: 'Waiting' },
    { id: 'done', label: 'Answered' },
    { id: 'all', label: 'All' },
  ];

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Legal questions</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Anonymous questions from the app. She reads your answer with her question code.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-2 rounded-2xl border border-line bg-surface px-3.5 py-2 text-sm font-medium text-ink hover:bg-surface-muted"
        >
          <RefreshCw className="size-4" aria-hidden /> Refresh
        </button>
      </div>

      <div role="tablist" aria-label="Filter questions" className="mb-4 flex gap-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={filter === t.id}
            onClick={() => setFilter(t.id)}
            className={cn(
              'rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
              filter === t.id ? 'bg-ink text-canvas' : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
            )}
          >
            {t.label}
            <span className="ml-1.5 text-xs opacity-70">{counts[t.id]}</span>
          </button>
        ))}
      </div>

      {error ? (
        <div role="alert" className="flex items-center justify-between rounded-2xl bg-sos-soft px-4 py-3 text-sm text-sos">
          Could not load questions.
          <button type="button" onClick={load} className="font-semibold underline-offset-2 hover:underline">
            Try again
          </button>
        </div>
      ) : items === null ? (
        <div className="space-y-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-36 animate-pulse rounded-3xl bg-surface-muted" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-line bg-surface px-6 py-16 text-center">
          <Scale className="mb-3 size-8 text-ink-muted" aria-hidden />
          <p className="font-semibold text-ink">{filter === 'open' ? 'No questions waiting' : 'Nothing here yet'}</p>
          <p className="mt-1 text-sm text-ink-muted">New questions from the app appear here.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {shown.map((q) => (
            <li key={q.id}>
              <QuestionCard question={q} onSaved={replace} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function QuestionCard({ question: q, onSaved }: { question: LegalQuestion; onSaved: (q: LegalQuestion) => void }) {
  const [answer, setAnswer] = useState(q.lawyerAnswer ?? '');
  const [editing, setEditing] = useState(q.status === 'open');
  const [showAi, setShowAi] = useState(false);
  const [busy, setBusy] = useState<'answered' | 'referred' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const status = STATUS_STYLE[q.status];

  const save = async (next: 'answered' | 'referred') => {
    if (!answer.trim()) {
      setError(next === 'referred' ? 'Write where she should go for help.' : 'Write an answer first.');
      return;
    }
    setBusy(next);
    setError(null);
    try {
      onSaved(await source.answerQuestion(q.id, answer.trim(), next));
      setEditing(false);
    } catch {
      setError('Could not save. Check your connection and try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <article className="rounded-3xl border border-line bg-surface p-5">
      <header className="mb-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="font-mono text-sm font-semibold text-ink">{q.code}</span>
        <span className={cn('rounded-full px-2.5 py-0.5 font-semibold', status.className)}>{status.label}</span>
        <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-ink-muted">{LANGUAGE_LABEL[q.language]}</span>
        <span className="ml-auto text-ink-muted" title={new Date(q.createdAt).toLocaleString()}>
          {timeAgo(q.createdAt)}
        </span>
      </header>

      <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-ink" lang={q.language}>
        {q.question}
      </p>

      {q.aiAnswer ? (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setShowAi((v) => !v)}
            aria-expanded={showAi}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink"
          >
            <MessageSquareText className="size-3.5" aria-hidden />
            What the app already told her
            <ChevronDown className={cn('size-3.5 transition', showAi && 'rotate-180')} aria-hidden />
          </button>
          {showAi ? (
            <p className="mt-2 whitespace-pre-wrap rounded-2xl bg-surface-muted px-4 py-3 text-sm text-ink-muted" lang={q.language}>
              {q.aiAnswer}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="mt-4 border-t border-line pt-4">
        {editing ? (
          <>
            <label htmlFor={`answer-${q.id}`} className="mb-1.5 block text-xs font-semibold text-ink">
              Your answer{q.language !== 'en' ? ` (she wrote in ${LANGUAGE_LABEL[q.language]})` : ''}
            </label>
            <textarea
              id={`answer-${q.id}`}
              value={answer}
              onChange={(e) => {
                setAnswer(e.target.value);
                setError(null);
              }}
              rows={5}
              maxLength={6000}
              placeholder="Plain words. Name the law and article where it helps, and one next step she can take."
              className="w-full resize-y rounded-2xl border border-line bg-canvas px-4 py-3 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/25"
            />
            {error ? (
              <p role="alert" className="mt-1.5 text-xs text-sos">
                {error}
              </p>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => save('answered')}
                disabled={busy !== null}
                className="inline-flex items-center gap-2 rounded-2xl bg-brand px-4 py-2 text-sm font-semibold text-brand-fg hover:opacity-90 disabled:opacity-60"
              >
                {busy === 'answered' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}
                Send answer
              </button>
              <button
                type="button"
                onClick={() => save('referred')}
                disabled={busy !== null}
                className="inline-flex items-center gap-2 rounded-2xl border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-surface-muted disabled:opacity-60"
              >
                {busy === 'referred' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Share2 className="size-4" aria-hidden />}
                Refer to legal aid
              </button>
              {q.status !== 'open' ? (
                <button
                  type="button"
                  onClick={() => {
                    setAnswer(q.lawyerAnswer ?? '');
                    setEditing(false);
                  }}
                  className="rounded-2xl px-3 py-2 text-sm font-medium text-ink-muted hover:text-ink"
                >
                  Cancel
                </button>
              ) : null}
            </div>
          </>
        ) : (
          <div>
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-ink">
              <CheckCircle2 className="size-3.5 text-mint" aria-hidden /> Your answer
            </p>
            <p className="whitespace-pre-wrap text-sm text-ink">{q.lawyerAnswer}</p>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="mt-2 text-xs font-medium text-ink-muted underline-offset-2 hover:text-ink hover:underline"
            >
              Edit answer
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
