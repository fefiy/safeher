'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { BookOpen, Loader2, Phone, Scale, Send, ShieldAlert } from 'lucide-react';
import { quickExit } from '@/components/site/quick-exit';
import { HelplineCall } from '@/components/site/helpline-call';
import { VoiceRecorder } from '@/components/voice/voice-recorder';
import { detectDanger } from '@/lib/danger';
import { takeHandoff, writeHandoff } from '@/lib/handoff';
import { telUrl } from '@/lib/service-links';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import type { Language } from '@/lib/types';
import { cn } from '@/lib/utils';
import { askLawyer } from './actions';

type Citation = { lawName: string; article: string; title?: string; excerpt?: string };
type Aid = { id: string; name: string; phone: string | null; address: string | null; hours: string | null };
type Result =
  | { type: 'sos'; selfHarm?: boolean }
  | { type: 'answer'; text: string; citations: Citation[]; source: 'rag' | 'builtin'; answerLang: Language; legalAid: Aid[] }
  | { type: 'fallback'; legalAid: Aid[]; unavailable?: boolean };

/** Her question, kept across Log in (sessionStorage, read once, 30 minutes). */
const LAWYER_HANDOFF_KEY = 'safeher:lawyer-question';
const LANG_CODES: Language[] = ['en', 'am', 'om', 'ti'];

const LANGS: Array<{ code: Language; label: string }> = [
  { code: 'am', label: 'አማርኛ' },
  { code: 'om', label: 'Afaan Oromoo' },
  { code: 'ti', label: 'ትግርኛ' },
  { code: 'en', label: 'English' },
];

export function AskRights({
  t,
  ta,
  tv,
  locale,
  loggedIn,
  quickExitLabel,
}: {
  t: Dictionary['rights'];
  ta: Dictionary['assist'];
  tv: Dictionary['voice'];
  locale: Language;
  loggedIn: boolean;
  quickExitLabel: string;
}) {
  const [lang, setLang] = useState<Language>(locale);
  const [text, setText] = useState('');
  const [asked, setAsked] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [showLawyer, setShowLawyer] = useState(false);

  // Back from Log in: reopen Ask a lawyer with what she had written.
  const handoffRead = useRef(false);
  useEffect(() => {
    if (handoffRead.current || !loggedIn) return;
    handoffRead.current = true;
    const raw = takeHandoff(LAWYER_HANDOFF_KEY);
    if (!raw) return;
    const nl = raw.indexOf('\n');
    const savedLang = raw.slice(0, nl) as Language;
    const question = raw.slice(nl + 1);
    setTimeout(() => {
      if (LANG_CODES.includes(savedLang)) setLang(savedLang);
      setAsked(question);
      setShowLawyer(true);
    }, 0);
  }, [loggedIn]);

  async function ask(question: string, questionLang: Language) {
    const q = question.trim();
    if (q.length < 3) {
      setError(t.ask.tooShort);
      return;
    }
    setError(null);
    setResult(null);
    setShowLawyer(false);
    setAsked(q);
    // Danger words are checked here too, so help shows even if the network is slow.
    const local = detectDanger(q);
    if (local.danger) setResult({ type: 'sos', selfHarm: local.selfHarm });
    setBusy(true);
    try {
      const res = await fetch('/api/rights/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: q, lang: questionLang }),
      });
      if (res.status === 429) return setError(t.ask.rateLimited);
      if (!res.ok) return setError(t.ask.error);
      const json = (await res.json()) as Result;
      setResult(json);
      if (json.type === 'fallback') setShowLawyer(true);
    } catch {
      setError(t.ask.error);
    } finally {
      setBusy(false);
    }
  }

  const aid = result && result.type !== 'sos' ? result.legalAid : [];

  return (
    <section aria-labelledby="ask-title" className="rounded-3xl border border-line bg-surface p-5 sm:p-6">
      <h2 id="ask-title" className="flex items-center gap-2 text-xl font-semibold text-ink">
        <Scale className="h-5 w-5 text-brand" aria-hidden="true" />
        {t.ask.title}
      </h2>
      <p className="mt-1 text-sm text-ink-muted">{t.ask.lead}</p>

      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(text, lang);
        }}
      >
        <div className="mb-2 flex flex-wrap gap-1" role="radiogroup" aria-label={ta.language}>
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              role="radio"
              aria-checked={lang === l.code}
              onClick={() => setLang(l.code)}
              className={cn(
                'rounded-full px-3 py-1 text-sm font-medium',
                lang === l.code ? 'bg-brand text-brand-fg' : 'bg-surface-muted text-ink hover:bg-lavender-soft',
              )}
            >
              {l.label}
            </button>
          ))}
        </div>
        <label htmlFor="rights-q" className="sr-only">
          {t.ask.title}
        </label>
        <textarea
          id="rights-q"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          maxLength={1500}
          lang={lang}
          placeholder={t.ask.placeholder}
          className="block w-full resize-y rounded-2xl border border-line bg-surface p-3 text-base text-ink placeholder:text-ink-muted/70"
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <VoiceRecorder
            key={lang}
            t={tv}
            locale={locale}
            initialLang={lang}
            explainBody={tv.explainChat}
            onText={(spoken, clip) => {
              setText(spoken);
              void ask(spoken, clip?.lang ?? lang);
            }}
          />
          <button
            type="submit"
            disabled={busy || !text.trim()}
            className="inline-flex h-11 items-center gap-1.5 rounded-2xl bg-brand px-5 font-semibold text-brand-fg hover:opacity-90 disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
            {busy ? t.ask.thinking : t.ask.submit}
          </button>
        </div>
      </form>

      <div aria-live="polite" className="mt-4 space-y-4">
        {error && <p className="rounded-2xl bg-surface-muted p-3 text-sm text-ink">{error}</p>}

        {result?.type === 'sos' && (
          <div role="alert" className="rounded-3xl border-2 border-sos bg-sos/5 p-4">
            <p className="flex items-center gap-2 font-semibold text-sos">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              {ta.dangerTitle}
            </p>
            <p className="mt-1 text-sm text-ink">{result.selfHarm ? ta.selfHarmBody : ta.dangerBody}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a href="tel:991" className="inline-flex h-11 items-center gap-2 rounded-2xl bg-sos px-4 font-semibold text-brand-fg">
                <Phone className="h-4 w-4" aria-hidden="true" />
                {ta.callPolice}
              </a>
              <HelplineCall label={ta.callHelpline} />
              <Link href="/services/shelter" className="inline-flex h-11 items-center rounded-2xl border border-line bg-surface px-4 font-semibold text-ink">
                {ta.shelters}
              </Link>
              <button type="button" onClick={quickExit} className="inline-flex h-11 items-center rounded-2xl border border-sos px-4 font-semibold text-sos">
                {quickExitLabel}
              </button>
            </div>
          </div>
        )}

        {result?.type === 'answer' && (
          <article className="rounded-3xl bg-lavender-soft/50 p-4">
            <h3 className="font-semibold text-ink">{t.ask.answerTitle}</h3>
            <p className="mt-2 whitespace-pre-line text-ink" lang={result.answerLang}>
              {result.text}
            </p>
            {result.citations.length > 0 && (
              <div className="mt-3">
                <p className="text-sm font-semibold text-ink">{t.ask.sources}</p>
                <ul className="mt-1 space-y-1">
                  {result.citations.map((c, i) => (
                    <li key={i} className="flex gap-2 text-sm text-ink">
                      <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                      <span>
                        <span className="font-medium">
                          {c.lawName}, {c.article}
                        </span>
                        {c.title ? ` — ${c.title}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="mt-3 text-xs font-medium text-ink-muted">
              {result.source === 'builtin' ? t.draftNote : t.ask.notAdvice}
            </p>
            {!showLawyer && (
              <button
                type="button"
                onClick={() => setShowLawyer(true)}
                className="mt-3 inline-flex h-10 items-center rounded-2xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-muted"
              >
                {t.lawyer.useQuestion}
              </button>
            )}
          </article>
        )}

        {result?.type === 'fallback' && (
          <div className="rounded-3xl bg-surface-muted p-4">
            <p className="font-semibold text-ink">{result.unavailable ? t.ask.unavailable : t.ask.fallbackTitle}</p>
            {!result.unavailable && <p className="mt-1 text-sm text-ink-muted">{t.ask.fallbackBody}</p>}
          </div>
        )}

        {aid.length > 0 && (result?.type === 'fallback' || showLawyer) && (
          <div>
            <p className="text-sm font-semibold text-ink">{t.legalAid}</p>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {aid.map((s) => (
                <li key={s.id} className="rounded-2xl border border-line bg-surface p-3 text-sm">
                  <Link href={`/services/legal/${s.id}`} className="font-semibold text-ink hover:underline">
                    {s.name}
                  </Link>
                  {s.address && <p className="text-ink-muted">{s.address}</p>}
                  {s.phone && (
                    <a href={telUrl(s.phone)} className="mt-1 inline-flex items-center gap-1 font-medium text-brand">
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      {s.phone}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {showLawyer && (
          <AskLawyer
            key={asked}
            t={t}
            initial={asked}
            lang={lang}
            aiAnswer={result?.type === 'answer' ? result.text : null}
            loggedIn={loggedIn}
          />
        )}
      </div>

      {!result && !showLawyer && (
        <button
          type="button"
          onClick={() => {
            setAsked(text);
            setShowLawyer(true);
          }}
          className="mt-4 text-sm font-semibold text-brand hover:underline"
        >
          {t.lawyer.title} →
        </button>
      )}
    </section>
  );
}

function AskLawyer({
  t,
  initial,
  lang,
  aiAnswer,
  loggedIn,
}: {
  t: Dictionary['rights'];
  initial: string;
  lang: Language;
  aiAnswer: string | null;
  loggedIn: boolean;
}) {
  const [question, setQuestion] = useState(initial);
  const [pending, start] = useTransition();
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!loggedIn) {
    return (
      <div className="rounded-3xl border border-line p-4">
        <h3 className="font-semibold text-ink">{t.lawyer.title}</h3>
        <p className="mt-1 text-sm text-ink-muted">{t.lawyer.lead}</p>
        <p className="mt-2 text-sm text-ink">{t.lawyer.loginNeeded}</p>
        <Link
          href="/login?next=/rights"
          onClick={() => writeHandoff(LAWYER_HANDOFF_KEY, `${lang}\n${initial}`)}
          className="mt-3 inline-flex h-11 items-center rounded-2xl bg-brand px-4 font-semibold text-brand-fg hover:opacity-90"
        >
          {t.lawyer.login}
        </Link>
      </div>
    );
  }

  if (sent) {
    return (
      <div role="status" className="rounded-3xl border border-line bg-lavender-soft/50 p-4">
        <p className="text-ink">{t.lawyer.sent.replace('{code}', sent)}</p>
        <Link href={`/rights/questions/${sent}`} className="mt-2 inline-block font-semibold text-brand hover:underline">
          {t.lawyer.view} →
        </Link>
      </div>
    );
  }

  return (
    <form
      className="rounded-3xl border border-line p-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const res = await askLawyer({ question, lang, aiAnswer });
          if (res.ok) setSent(res.code);
          else setError(res.error === 'login' ? t.lawyer.loginNeeded : t.lawyer.error);
        });
      }}
    >
      <h3 className="font-semibold text-ink">{t.lawyer.title}</h3>
      <p className="mt-1 text-sm text-ink-muted">{t.lawyer.lead}</p>
      <label htmlFor="lawyer-q" className="mt-3 block text-sm font-medium text-ink">
        {t.lawyer.label}
      </label>
      <textarea
        id="lawyer-q"
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        rows={4}
        maxLength={2000}
        lang={lang}
        className="mt-1 block w-full resize-y rounded-2xl border border-line bg-surface p-3 text-base text-ink"
      />
      {error && <p className="mt-2 text-sm text-sos">{error}</p>}
      <button
        type="submit"
        disabled={pending || question.trim().length < 5}
        className="mt-3 inline-flex h-11 items-center gap-1.5 rounded-2xl bg-brand px-4 font-semibold text-brand-fg hover:opacity-90 disabled:opacity-50"
      >
        {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {t.lawyer.submit}
      </button>
    </form>
  );
}
