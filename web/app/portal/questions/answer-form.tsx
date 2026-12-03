'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { createClient } from '@/lib/supabase/client';
import type { Language } from '@/lib/types';
import { answerQuestion } from './actions';

export function AnswerForm({ id, lang, t }: { id: string; lang: Language; t: Dictionary['lawyerInbox'] }) {
  const router = useRouter();
  const [answer, setAnswer] = useState('');
  const [pending, start] = useTransition();

  const submit = (refer: boolean) =>
    start(async () => {
      const res = await answerQuestion({ id, answer, refer });
      if (!res.ok) return void toast.error(t.error);
      toast.success(t.sent);
      router.refresh();
    });

  return (
    <form
      className="mt-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
    >
      <label htmlFor={`answer-${id}`} className="text-sm font-medium text-ink">
        {t.yourAnswer}
      </label>
      <textarea
        id={`answer-${id}`}
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        rows={5}
        maxLength={6000}
        lang={lang}
        placeholder={t.placeholder}
        className="mt-1 block w-full resize-y rounded-2xl border border-line bg-surface p-3 text-base text-ink placeholder:text-ink-muted/70"
      />
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending || answer.trim().length < 10}
          className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-brand px-4 text-sm font-semibold text-brand-fg disabled:opacity-50"
        >
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {t.send}
        </button>
        <button
          type="button"
          disabled={pending || answer.trim().length < 10}
          onClick={() => submit(true)}
          className="inline-flex h-10 items-center rounded-2xl border border-line bg-surface px-4 text-sm font-semibold text-ink disabled:opacity-50"
        >
          {t.refer}
        </button>
      </div>
    </form>
  );
}

/** New questions appear without reloading (Realtime; RLS lets only legal providers receive rows). */
export function QuestionsRealtime() {
  const router = useRouter();
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel('legal-questions')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'legal_questions' }, () => router.refresh())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [router]);
  return null;
}
