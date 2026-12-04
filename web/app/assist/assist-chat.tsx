'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bot, FileHeart, Loader2, MapPin, Phone, RotateCcw, Send, ShieldAlert, UserRound } from 'lucide-react';
import { quickExit } from '@/components/site/quick-exit';
import { HelplineCall } from '@/components/site/helpline-call';
import { VoiceRecorder } from '@/components/voice/voice-recorder';
import { detectDanger } from '@/lib/danger';
import { writeHandoff } from '@/lib/handoff';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { STORY_HANDOFF_KEY } from '@/lib/referral';
import type { Language } from '@/lib/types';
import { cn } from '@/lib/utils';

type Msg = { role: 'user' | 'assistant'; content: string };

const LANGS: Array<{ code: Language; label: string }> = [
  { code: 'am', label: 'አማርኛ' },
  { code: 'om', label: 'Afaan Oromoo' },
  { code: 'ti', label: 'ትግርኛ' },
  { code: 'en', label: 'English' },
];

// First message in the chosen reply language. Drafts — to be checked by native speakers (W8).
const WELCOME: Record<Exclude<Language, 'en'>, string> = {
  am: 'ሰላም። ላዳምጥሽ እና እርዳታ እንድታገኚ ልረዳሽ እዚህ ነኝ። የሆነውን በራስሽ ቃላት ልትነግሪኝ ትችያለሽ። መጀመሪያ — አሁን ደህና ነሽ?',
  om: 'Akkam. Si dhaggeeffachuu fi deeggarsa akka argattu si gargaaruuf asan jira. Waan si mudate jechoota keetiin natti himuu dandeessa. Duraan dursee — amma nageenya qabdaa?',
  ti: 'ሰላም። ክሰምዓኪን ሓገዝ ክትረኽቢ ክሕግዘክን ኣብዚ ኣለኹ። ዝኾነ ነገር ብቓላትኪ ክትነግርኒ ትኽእሊ ኢኺ። ቅድሚ ኩሉ — ሕጂ ውሑስ ዲኺ?',
};

/**
 * The chat lives only in this component's memory: nothing in localStorage, cookies or the
 * database. Leaving the page, New chat or Quick Exit forgets it.
 */
export function AssistChat({
  t,
  tv,
  locale,
  loggedIn,
  quickExitLabel,
}: {
  quickExitLabel: string;
  t: Dictionary['assist'];
  tv: Dictionary['voice'];
  locale: Language;
  loggedIn: boolean;
}) {
  const router = useRouter();
  const [lang, setLang] = useState<Language>(locale);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [danger, setDanger] = useState<{ on: boolean; selfHarm: boolean }>({ on: false, selfHarm: false });
  const endRef = useRef<HTMLDivElement>(null);

  const welcome = lang === 'en' ? t.welcome : WELCOME[lang];
  const userText = messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n');

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, busy]);

  useEffect(() => {
    const clear = () => setMessages([]);
    window.addEventListener('safeher:quick-exit', clear);
    return () => window.removeEventListener('safeher:quick-exit', clear);
  }, []);

  async function send(text: string) {
    const content = text.trim().slice(0, 2000);
    if (!content || busy) return;
    const local = detectDanger(content);
    if (local.danger) setDanger({ on: true, selfHarm: local.selfHarm || danger.selfHarm });
    // The welcome is shown as the first assistant turn so the model knows what it asked.
    const history: Msg[] = [...messages, { role: 'user', content }];
    setMessages(history);
    setInput('');
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lang, messages: [{ role: 'assistant', content: welcome }, ...history].slice(-24) }),
      });
      const json = (await res.json().catch(() => ({}))) as { reply?: string; danger?: boolean; selfHarm?: boolean; error?: string };
      if (json.danger) setDanger((d) => ({ on: true, selfHarm: d.selfHarm || !!json.selfHarm }));
      if (!res.ok || !json.reply) {
        setError(json.error === 'rate_limited' ? t.rateLimited : t.error);
      } else {
        setMessages((m) => [...m, { role: 'assistant', content: json.reply! }]);
      }
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  function toReferral() {
    writeHandoff(STORY_HANDOFF_KEY, userText);
    const target = '/referral/new?from=assist';
    router.push(loggedIn ? target : `/login?next=${encodeURIComponent(target)}`);
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{t.title}</h1>
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-lavender-soft px-2.5 py-0.5 text-xs font-medium text-ink">
            <Bot className="h-3.5 w-3.5" aria-hidden="true" />
            {t.aiBadge}
          </p>
          <p className="mt-1 max-w-xl text-sm text-ink-muted">{t.lead}</p>
        </div>
        <label className="text-sm text-ink">
          <span className="sr-only">{t.language}</span>
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value as Language)}
            aria-label={t.language}
            className="h-10 rounded-2xl border border-line bg-surface px-3"
          >
            {LANGS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {danger.on && (
        <div role="alert" className="sticky top-2 z-20 mt-4 rounded-3xl border-2 border-sos bg-sos-soft p-4 shadow-sm">
          <p className="flex items-center gap-2 font-semibold text-sos">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            {t.dangerTitle}
          </p>
          <p className="mt-1 text-sm text-ink">{danger.selfHarm ? t.selfHarmBody : t.dangerBody}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a href="tel:991" className="inline-flex h-11 items-center gap-2 rounded-2xl bg-sos px-4 font-semibold text-brand-fg">
              <Phone className="h-4 w-4" aria-hidden="true" />
              {t.callPolice}
            </a>
            <HelplineCall label={t.callHelpline} />
            <Link href="/services/shelter" target="_blank" className="inline-flex h-11 items-center rounded-2xl border border-line bg-surface px-4 font-semibold text-ink">
              {t.shelters}
            </Link>
            <button type="button" onClick={quickExit} className="inline-flex h-11 items-center rounded-2xl border border-sos px-4 font-semibold text-sos">
              {quickExitLabel}
            </button>
          </div>
        </div>
      )}

      <div className="mt-6 space-y-3" aria-live="polite">
        <Bubble role="assistant" lang={lang}>
          {welcome}
        </Bubble>
        {messages.map((m, i) => (
          <Bubble key={i} role={m.role} lang={lang}>
            {m.content}
          </Bubble>
        ))}
        {busy && (
          <p className="flex items-center gap-2 text-sm text-ink-muted" role="status">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            {t.thinking}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-2xl bg-peach-soft px-4 py-3 text-sm text-ink">
            {error}
          </p>
        )}
        <div ref={endRef} />
      </div>

      {messages.length > 0 && (
        <div className="mt-5 flex flex-wrap gap-2">
          {userText.length >= 8 && (
            <button
              type="button"
              onClick={toReferral}
              title={t.actions.referralHint}
              className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-brand px-4 text-sm font-semibold text-brand-fg hover:opacity-90"
            >
              <FileHeart className="h-4 w-4" aria-hidden="true" />
              {t.actions.referral}
            </button>
          )}
          <Link href="/services" className="inline-flex h-10 items-center gap-1.5 rounded-2xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-muted">
            <MapPin className="h-4 w-4" aria-hidden="true" />
            {t.actions.services}
          </Link>
          <Link href="/services/one-stop" className="inline-flex h-10 items-center gap-1.5 rounded-2xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-muted">
            <UserRound className="h-4 w-4" aria-hidden="true" />
            {t.actions.person}
          </Link>
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setDanger({ on: false, selfHarm: false });
              setError(null);
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-2xl px-3 text-sm font-medium text-ink-muted hover:text-ink"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {t.actions.newChat}
          </button>
        </div>
      )}

      <form
        className="sticky bottom-3 mt-6 rounded-3xl border border-line bg-surface p-3 shadow-sm"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send(input);
            }
          }}
          rows={2}
          maxLength={2000}
          lang={lang}
          placeholder={t.placeholder}
          aria-label={t.placeholder}
          className="block w-full resize-none rounded-2xl bg-transparent p-2 text-base text-ink placeholder:text-ink-muted/70 focus-visible:outline-none"
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <VoiceRecorder
            key={lang}
            t={tv}
            locale={locale}
            initialLang={lang}
            explainBody={tv.explainChat}
            onText={(text) => void send(text)}
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-brand px-4 text-sm font-semibold text-brand-fg hover:opacity-90 disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            {t.send}
          </button>
        </div>
      </form>
      <p className="mt-2 text-center text-xs text-ink-muted">{t.aiNote}</p>
    </div>
  );
}

function Bubble({ role, lang, children }: { role: Msg['role']; lang: Language; children: React.ReactNode }) {
  return (
    <div className={cn('flex', role === 'user' ? 'justify-end' : 'justify-start')}>
      <p
        lang={lang}
        className={cn(
          'max-w-[85%] whitespace-pre-wrap rounded-3xl px-4 py-3 text-[15px] leading-relaxed',
          role === 'user' ? 'rounded-br-md bg-brand text-brand-fg' : 'rounded-bl-md border border-line bg-surface text-ink',
        )}
      >
        {children}
      </p>
    </div>
  );
}
