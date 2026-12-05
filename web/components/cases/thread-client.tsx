'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Send } from 'lucide-react';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { createClient } from '@/lib/supabase/client';
import type { CaseMessage, Language } from '@/lib/types';
import { cn } from '@/lib/utils';
import { postMessage } from './thread-actions';

const MAX = 2000;

export function ThreadClient({
  reportId,
  referralId,
  messages,
  t,
  locale,
}: {
  reportId: string;
  referralId: string | null;
  messages: CaseMessage[];
  t: Dictionary['caseAdmin']['thread'];
  locale: Language;
}) {
  const router = useRouter();
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const listRef = useRef<HTMLOListElement>(null);

  // New messages in this case arrive through Realtime (RLS decides who receives them).
  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const channel = supabase
      .channel(`thread-${reportId}-${referralId ?? 'survivor'}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'case_messages', filter: `report_id=eq.${reportId}` }, (payload) => {
        const row = payload.new as { referral_id?: string | null };
        if ((row.referral_id ?? null) !== referralId) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => router.refresh(), 250);
      })
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [reportId, referralId, router]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length]);

  const when = (iso: string) =>
    new Date(iso).toLocaleString(locale === 'en' ? 'en-GB' : locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  const submit = () => {
    const text = body.trim();
    if (!text) return;
    if (text.length > MAX) {
      setError(t.tooLong);
      return;
    }
    setError(null);
    start(async () => {
      const res = await postMessage(reportId, referralId, text);
      if (!res.ok) {
        setError(res.error === 'rate_limited' ? t.rateLimited : t.failed);
        return;
      }
      setBody('');
      router.refresh();
    });
  };

  return (
    <div className="rounded-3xl border border-line bg-surface">
      <ol ref={listRef} className="max-h-96 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {messages.length === 0 && <li className="py-4 text-center text-sm text-ink-muted">{t.empty}</li>}
        {messages.map((m) => (
          <li key={m.id} className={cn('flex flex-col', m.mine ? 'items-end' : 'items-start')}>
            <span className="mb-0.5 text-xs text-ink-muted">
              {m.senderLabel} · {when(m.createdAt)}
            </span>
            <p
              className={cn(
                'max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm',
                m.mine ? 'bg-brand text-brand-fg' : 'bg-surface-muted text-ink',
              )}
            >
              {m.body}
            </p>
          </li>
        ))}
      </ol>
      <form
        className="border-t border-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {error && (
          <p role="alert" className="mb-2 text-sm text-sos">
            {error}
          </p>
        )}
        <div className="flex items-end gap-2">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                submit();
              }
            }}
            rows={2}
            maxLength={MAX}
            placeholder={t.placeholder}
            aria-label={t.placeholder}
            className="block min-h-11 w-full resize-y rounded-2xl border border-line bg-surface px-3 py-2 text-sm text-ink"
          />
          <button
            type="submit"
            disabled={pending || !body.trim()}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-2xl bg-brand px-4 text-sm font-semibold text-brand-fg disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            {t.send}
          </button>
        </div>
      </form>
    </div>
  );
}
