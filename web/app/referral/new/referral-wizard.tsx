'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Check, ListChecks, Loader2, Mic, Phone, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { HelplineCall } from '@/components/site/helpline-call';
import { VoiceRecorder, type VoiceClip } from '@/components/voice/voice-recorder';
import { takeHandoff } from '@/lib/handoff';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import {
  ABUSE_TYPES,
  CONSENT_FIELDS,
  DEFAULT_CONSENT,
  INJURED_OPTIONS,
  NEED_OPTIONS,
  WHEN_OPTIONS,
  emptyDraft,
  STORY_HANDOFF_KEY,
  needsUrgentHealthCare,
  type Extraction,
  type NeedOption,
  type ReferralDraft,
} from '@/lib/referral';
import type { Language } from '@/lib/types';
import { cn } from '@/lib/utils';
import { submitReferral } from './actions';

const STEPS = ['start', 'safety', 'what', 'when', 'injured', 'needs', 'consent', 'story', 'contact', 'review'] as const;
type Step = (typeof STEPS)[number];

interface Props {
  t: Dictionary['referral'];
  tv: Dictionary['voice'];
  locale: Language;
  service: { id: string; name: string; need: NeedOption | null } | null;
  defaultSafeContact: ReferralDraft['safeContact'];
  /** False for username accounts, which have no email. */
  canEmail: boolean;
}

function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, k) => String(values[k] ?? ''));
}

function withConsent(draft: ReferralDraft, needs: NeedOption[]): ReferralDraft {
  const consent = { ...draft.consent };
  for (const n of needs) consent[n] ??= [...DEFAULT_CONSENT[n]];
  return { ...draft, needs, consent };
}

export function ReferralWizard({ t, tv, locale, service, defaultSafeContact, canEmail }: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState<ReferralDraft>(() => {
    const d = { ...emptyDraft(service?.id ?? null), safeContact: defaultSafeContact };
    return service?.need ? withConsent(d, [service.need]) : d;
  });
  const [stepIndex, setStepIndex] = useState(0);
  const [answered, setAnswered] = useState<Set<Step>>(new Set());
  const [safetyAnswer, setSafetyAnswer] = useState<'yes' | 'no' | null>(null);
  const [autoHealth, setAutoHealth] = useState(false);
  const [prefill, setPrefill] = useState<'idle' | 'reading' | 'filled' | 'nothing'>('idle');
  const [stepError, setStepError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Recordings she confirmed; kept in memory and uploaded with the case when she sends it.
  const [clips, setClips] = useState<VoiceClip[]>([]);
  const [savingVoice, setSavingVoice] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const step = STEPS[stepIndex];
  const total = STEPS.length;

  // Quick Exit: forget everything she typed.
  useEffect(() => {
    const clear = () => {
      setDraft(emptyDraft());
      setClips([]);
    };
    window.addEventListener('safeher:quick-exit', clear);
    return () => window.removeEventListener('safeher:quick-exit', clear);
  }, []);

  // Move focus to the new question for screen readers and keyboards.
  useEffect(() => {
    headingRef.current?.focus();
  }, [stepIndex]);

  function update(patch: Partial<ReferralDraft>) {
    setDraft((d) => ({ ...d, ...patch }));
    setStepError(null);
  }

  function goTo(target: Step) {
    setStepError(null);
    setStepIndex(STEPS.indexOf(target));
    window.scrollTo({ top: 0 });
  }

  function next() {
    if (step === 'safety' && safetyAnswer === null) return setStepError(t.chooseOne);
    if (step === 'what' && draft.abuseTypes.length === 0) return setStepError(t.chooseOne);
    if (step === 'needs' && draft.needs.length === 0) return setStepError(t.chooseOne);
    setAnswered((s) => new Set(s).add(step));

    // Entering the needs step after sexual violence in the last 72h: add health care once.
    if (step === 'injured' && needsUrgentHealthCare(draft) && !draft.needs.includes('health') && !autoHealth) {
      setDraft((d) => withConsent(d, ['health', ...d.needs]));
      setAutoHealth(true);
    }
    goTo(STEPS[Math.min(stepIndex + 1, total - 1)]);
  }

  function back() {
    if (stepIndex > 0) goTo(STEPS[stepIndex - 1]);
  }

  async function fromStory(text: string, clip: VoiceClip | null, viaVoice = true) {
    update({ description: text, viaVoice });
    if (clip) setClips((c) => [...c, clip]);
    setPrefill('reading');
    try {
      const res = await fetch('/api/referral/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const json = (await res.json()) as { result?: Extraction };
      const r = json.result;
      const found = r && (r.abuseTypes.length > 0 || r.when || r.injured || r.needs.length > 0 || r.inDanger !== null);
      if (r && found) {
        setDraft((d) => {
          let n: ReferralDraft = {
            ...d,
            abuseTypes: r.abuseTypes.length ? r.abuseTypes : d.abuseTypes,
            when: r.when ?? d.when,
            injured: r.injured ?? d.injured,
            inDanger: r.inDanger ?? d.inDanger,
          };
          if (r.needs.length) n = withConsent(n, Array.from(new Set([...d.needs, ...r.needs])));
          return n;
        });
        if (r.inDanger !== null) setSafetyAnswer(r.inDanger ? 'no' : 'yes');
        setPrefill('filled');
      } else {
        setPrefill('nothing');
      }
    } catch {
      setPrefill('nothing');
    }
    goTo('safety');
  }

  // Handed over from the Assist bot: her words, kept only until this page reads them.
  const handoffRead = useRef(false);
  useEffect(() => {
    if (handoffRead.current) return;
    handoffRead.current = true;
    const story = takeHandoff(STORY_HANDOFF_KEY);
    if (!story) return;
    // Not cancelled on unmount: the stored copy is already gone, so this is its only use.
    setTimeout(() => void fromStory(story.slice(0, 5000), null, false), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function send() {
    setSubmitError(null);
    startTransition(async () => {
      const result = await submitReferral(draft);
      if (result.ok) {
        let failed = 0;
        if (clips.length > 0) {
          setSavingVoice(true);
          for (const clip of clips) {
            const form = new FormData();
            form.append('audio', clip.audio, 'voice');
            form.append('code', result.code);
            form.append('lang', clip.lang);
            form.append('transcript', clip.transcript);
            form.append('seconds', String(clip.seconds));
            form.append('source', 'referral');
            const ok = await fetch('/api/voice/upload', { method: 'POST', body: form })
              .then((r) => r.ok)
              .catch(() => false);
            if (!ok) failed += 1;
          }
          setClips([]);
        }
        const query = failed > 0 ? '?voice=failed' : '';
        router.replace(`/referral/${encodeURIComponent(result.code)}/result${query}`);
      } else if (result.error === 'auth') {
        router.push('/login?next=/referral/new');
      } else {
        setSubmitError(t.review.error);
      }
    });
  }

  const toggle = <T extends string>(list: T[], value: T) =>
    list.includes(value) ? list.filter((x) => x !== value) : [...list, value];

  const optionClass = (selected: boolean) =>
    cn(
      'flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-brand',
      selected ? 'border-brand bg-brand-soft' : 'border-line bg-surface hover:bg-surface-muted',
    );

  const tick = (on: boolean) => (
    <span
      className={cn(
        'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border',
        on ? 'border-brand bg-brand text-brand-fg' : 'border-line bg-surface',
      )}
      aria-hidden="true"
    >
      {on && <Check className="h-3.5 w-3.5" />}
    </span>
  );

  const heading = (title: string, lead?: string) => (
    <div>
      <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold tracking-tight text-ink outline-none sm:text-3xl">
        {title}
      </h1>
      {lead && <p className="mt-2 text-ink-muted">{lead}</p>}
    </div>
  );

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      {/* Progress */}
      {step !== 'start' && (
        <div className="mb-6">
          <div className="flex items-center justify-between text-sm text-ink-muted">
            <button type="button" onClick={back} className="inline-flex items-center gap-1 font-medium text-brand hover:underline">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {t.back}
            </button>
            <span>{fill(t.progress, { n: stepIndex + 1, total })}</span>
          </div>
          <div
            className="mt-2 h-2 overflow-hidden rounded-full bg-surface-muted"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={total}
            aria-valuenow={stepIndex + 1}
          >
            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${((stepIndex + 1) / total) * 100}%` }} />
          </div>
        </div>
      )}

      {prefill === 'filled' && step !== 'start' && step !== 'review' && (
        <p className="mb-4 flex items-start gap-2 rounded-2xl bg-lavender-soft px-4 py-3 text-sm text-ink" role="status">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-lavender" aria-hidden="true" />
          {t.start.voiceFilled}
        </p>
      )}
      {prefill === 'nothing' && step === 'safety' && (
        <p className="mb-4 rounded-2xl bg-peach-soft px-4 py-3 text-sm text-ink" role="status">
          {t.start.voiceNothing}
        </p>
      )}

      {step === 'start' && (
        <div>
          {heading(t.start.title, t.start.lead)}
          <ul className="mt-6 space-y-2">
            {t.start.points.map((p) => (
              <li key={p} className="flex gap-2 text-ink">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-mint" aria-hidden="true" />
                <span>{p}</span>
              </li>
            ))}
          </ul>
          {service && (
            <p className="mt-6 rounded-2xl bg-mint-soft px-4 py-3 text-sm text-ink">{fill(t.needs.chosenService, { name: service.name })}</p>
          )}
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            <div className="rounded-3xl border border-line bg-surface p-5">
              <Mic className="h-6 w-6 text-brand" aria-hidden="true" />
              <h2 className="mt-2 font-semibold text-ink">{t.start.voiceTitle}</h2>
              <p className="mt-1 text-sm text-ink-muted">{t.start.voiceBody}</p>
              {prefill === 'reading' ? (
                <p className="mt-4 flex items-center gap-2 text-sm text-ink-muted" role="status">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  {t.start.voiceReading}
                </p>
              ) : (
                <VoiceRecorder t={tv} locale={locale} onText={fromStory} className="mt-4" label={t.start.voiceTitle} />
              )}
            </div>
            <div className="rounded-3xl border border-line bg-surface p-5">
              <ListChecks className="h-6 w-6 text-brand" aria-hidden="true" />
              <h2 className="mt-2 font-semibold text-ink">{t.start.stepsTitle}</h2>
              <p className="mt-1 text-sm text-ink-muted">{t.start.stepsBody}</p>
              <button
                type="button"
                onClick={next}
                disabled={prefill === 'reading'}
                className="mt-4 inline-flex h-10 items-center rounded-2xl bg-brand px-4 text-sm font-semibold text-brand-fg hover:opacity-90 disabled:opacity-50"
              >
                {t.next}
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 'safety' && (
        <div>
          {heading(t.safety.title)}
          <div className="mt-6 space-y-3">
            {(['yes', 'no'] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={safetyAnswer === v}
                onClick={() => {
                  setSafetyAnswer(v);
                  update({ inDanger: v === 'no' });
                }}
                className={optionClass(safetyAnswer === v)}
              >
                <span className="font-semibold text-ink">{v === 'yes' ? t.safety.yes : t.safety.no}</span>
              </button>
            ))}
          </div>
          {safetyAnswer === 'no' && (
            <div className="mt-6 rounded-3xl bg-sos-soft p-5" role="alert">
              <h2 className="flex items-center gap-2 font-semibold text-sos">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                {t.safety.dangerTitle}
              </h2>
              <p className="mt-1 text-sm text-ink">{t.safety.dangerBody}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a href="tel:991" className="inline-flex h-11 items-center gap-2 rounded-2xl bg-sos px-4 font-semibold text-brand-fg">
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  {t.safety.callPolice}
                </a>
                <HelplineCall label={t.safety.callHelpline} />
                <Link
                  href="/services/shelter"
                  target="_blank"
                  className="inline-flex h-11 items-center rounded-2xl border border-line bg-surface px-4 font-semibold text-ink"
                >
                  {t.safety.findShelter}
                </Link>
              </div>
            </div>
          )}
        </div>
      )}

      {step === 'what' && (
        <div>
          {heading(t.what.title, t.what.lead)}
          <div className="mt-6 space-y-3">
            {ABUSE_TYPES.map((a) => {
              const on = draft.abuseTypes.includes(a);
              return (
                <button key={a} type="button" aria-pressed={on} onClick={() => update({ abuseTypes: toggle(draft.abuseTypes, a) })} className={optionClass(on)}>
                  {tick(on)}
                  <span>
                    <span className="block font-semibold text-ink">{t.what.options[a].label}</span>
                    <span className="block text-sm text-ink-muted">{t.what.options[a].hint}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {step === 'when' && (
        <div>
          {heading(t.when.title, t.when.lead)}
          <div className="mt-6 space-y-3" role="radiogroup">
            {WHEN_OPTIONS.map((w) => (
              <button key={w} type="button" role="radio" aria-checked={draft.when === w} onClick={() => update({ when: w })} className={optionClass(draft.when === w)}>
                <span className="font-semibold text-ink">{t.when.options[w]}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 'injured' && (
        <div>
          {heading(t.injured.title)}
          <div className="mt-6 space-y-3" role="radiogroup">
            {INJURED_OPTIONS.map((v) => (
              <button key={v} type="button" role="radio" aria-checked={draft.injured === v} onClick={() => update({ injured: v })} className={optionClass(draft.injured === v)}>
                <span className="font-semibold text-ink">{t.injured.options[v]}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 'needs' && (
        <div>
          {heading(t.needs.title, t.needs.lead)}
          {needsUrgentHealthCare(draft) && (
            <div className="mt-4 rounded-2xl bg-peach-soft px-4 py-3 text-sm text-ink" role="note">
              <p className="font-semibold">{t.needs.urgentTitle}</p>
              <p className="mt-0.5">{t.needs.urgentBody}</p>
            </div>
          )}
          <div className="mt-6 space-y-3">
            {NEED_OPTIONS.map((n) => {
              const on = draft.needs.includes(n);
              return (
                <button key={n} type="button" aria-pressed={on} onClick={() => setDraft((d) => withConsent(d, toggle(d.needs, n)))} className={optionClass(on)}>
                  {tick(on)}
                  <span>
                    <span className="block font-semibold text-ink">{t.needs.options[n].label}</span>
                    <span className="block text-sm text-ink-muted">{t.needs.options[n].hint}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {step === 'consent' && (
        <div>
          {heading(t.consent.title, t.consent.lead)}
          <div className="mt-6 space-y-4">
            {draft.needs.map((n) => {
              const fields = draft.consent[n] ?? [];
              return (
                <fieldset key={n} className="rounded-3xl border border-line bg-surface p-5">
                  <legend className="px-1 font-semibold text-ink">{t.needs.options[n].label}</legend>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {CONSENT_FIELDS.map((f) => {
                      const on = fields.includes(f);
                      return (
                        <label key={f} className="flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-surface-muted">
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={() => update({ consent: { ...draft.consent, [n]: toggle(fields, f) } })}
                            className="h-5 w-5 accent-[var(--primary)]"
                          />
                          <span className="text-ink">{t.consent.fields[f]}</span>
                        </label>
                      );
                    })}
                  </div>
                  {fields.length === 0 && <p className="mt-2 text-xs text-ink-muted">{t.consent.none}</p>}
                </fieldset>
              );
            })}
          </div>
        </div>
      )}

      {step === 'story' && (
        <div>
          {heading(t.story.title, t.story.lead)}
          <textarea
            value={draft.description}
            onChange={(e) => update({ description: e.target.value })}
            rows={8}
            maxLength={5000}
            placeholder={t.story.placeholder}
            aria-label={t.story.title}
            className="mt-6 block w-full rounded-2xl border border-line bg-surface p-4 text-base text-ink placeholder:text-ink-muted/70 focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-brand/30"
          />
          <VoiceRecorder
            t={tv}
            locale={locale}
            className="mt-3"
            onText={(text, clip) => {
              update({ description: draft.description ? `${draft.description}\n${text}` : text, viaVoice: true });
              if (clip) setClips((c) => [...c, clip]);
            }}
          />
        </div>
      )}

      {step === 'contact' && (
        <div>
          {heading(t.contact.title)}
          <div className="mt-6 space-y-3" role="radiogroup">
            {(
              [
                ['in_app_only', t.contact.inAppOnly, t.contact.inAppOnlyHint],
                ['email_ok', t.contact.emailOk, t.contact.emailOkHint],
              ] as const
            ).filter(([v]) => canEmail || v !== 'email_ok').map(([v, label, hint]) => (
              <button key={v} type="button" role="radio" aria-checked={draft.safeContact === v} onClick={() => update({ safeContact: v })} className={optionClass(draft.safeContact === v)}>
                <span>
                  <span className="block font-semibold text-ink">{label}</span>
                  <span className="block text-sm text-ink-muted">{hint}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 'review' && (
        <div>
          {heading(t.review.title)}
          <dl className="mt-6 divide-y divide-line rounded-3xl border border-line bg-surface">
            {(
              [
                ['safety', t.safety.title, draft.inDanger ? t.review.notSafe : t.review.safe],
                ['what', t.what.title, draft.abuseTypes.map((a) => t.what.options[a].label).join(', ') || t.review.none],
                ['when', t.when.title, t.when.options[draft.when]],
                ['injured', t.injured.title, t.injured.options[draft.injured]],
                ['needs', t.needs.title, draft.needs.map((n) => t.needs.options[n].label).join(', ') || t.review.none],
                [
                  'consent',
                  t.consent.title,
                  draft.needs
                    .map((n) => `${t.needs.options[n].label}: ${(draft.consent[n] ?? []).map((f) => t.consent.fields[f]).join(', ') || '—'}`)
                    .join(' · '),
                ],
                ['story', t.story.title, draft.description ? `${draft.description.slice(0, 140)}${draft.description.length > 140 ? '…' : ''}` : t.review.none],
                ['contact', t.contact.title, draft.safeContact === 'email_ok' ? t.contact.emailOk : t.contact.inAppOnly],
              ] as const
            ).map(([target, label, value]) => (
              <div key={target} className="flex items-start justify-between gap-4 p-4">
                <div className="min-w-0">
                  <dt className="text-sm text-ink-muted">{label}</dt>
                  <dd className="mt-0.5 break-words text-ink">{value}</dd>
                </div>
                <button type="button" onClick={() => goTo(target)} className="shrink-0 text-sm font-medium text-brand hover:underline">
                  {t.review.edit}
                </button>
              </div>
            ))}
          </dl>
          {clips.length > 0 && (
            <div className="mt-6 flex items-start justify-between gap-4 rounded-2xl border border-line bg-surface p-4">
              <div>
                <p className="flex items-center gap-1.5 font-semibold text-ink">
                  <Mic className="h-4 w-4 text-brand" aria-hidden="true" />
                  {fill(t.review.voiceTitle, { n: clips.length })}
                </p>
                <p className="mt-0.5 text-sm text-ink-muted">{t.review.voiceBody}</p>
              </div>
              <button
                type="button"
                onClick={() => setClips([])}
                className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-brand hover:underline"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {t.review.voiceRemove}
              </button>
            </div>
          )}
          <p className="mt-6 rounded-2xl bg-lavender-soft px-4 py-3 text-sm text-ink">{t.review.statement}</p>
          {submitError && (
            <p role="alert" className="mt-4 rounded-2xl bg-sos-soft px-4 py-3 text-sm text-sos">
              {submitError}
            </p>
          )}
          <button
            type="button"
            onClick={send}
            disabled={pending}
            className="mt-6 inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand px-6 text-lg font-semibold text-brand-fg hover:opacity-90 disabled:opacity-60"
          >
            {pending && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
            {savingVoice ? t.review.savingVoice : pending ? t.review.sending : t.review.send}
          </button>
        </div>
      )}

      {stepError && (
        <p role="alert" className="mt-4 text-sm font-medium text-sos">
          {stepError}
        </p>
      )}

      {step !== 'start' && step !== 'review' && (
        <div className="mt-8 flex items-center gap-3">
          <button
            type="button"
            onClick={next}
            className="inline-flex h-12 flex-1 items-center justify-center rounded-2xl bg-brand px-6 font-semibold text-brand-fg hover:opacity-90 sm:flex-none"
          >
            {step === 'safety' && safetyAnswer === 'no' ? t.safety.continue : t.next}
          </button>
          {(step === 'story' || step === 'injured' || step === 'when') && !answered.has(step) && (
            <button type="button" onClick={next} className="h-12 px-4 font-medium text-ink-muted hover:text-ink">
              {t.skip}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
