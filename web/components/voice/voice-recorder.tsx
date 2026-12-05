'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Loader2, Mic, RotateCcw, Square, Trash2 } from 'lucide-react';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import type { Language } from '@/lib/types';
import { cn } from '@/lib/utils';

const MAX_SECONDS = 180;
const VOICE_LANGS: Array<{ code: Language; label: string }> = [
  { code: 'am', label: 'አማርኛ' },
  { code: 'om', label: 'Afaan Oromoo' },
  { code: 'ti', label: 'ትግርኛ' },
  { code: 'en', label: 'English' },
];

type Phase = 'idle' | 'explain' | 'recording' | 'transcribing' | 'review';

/** A recording she confirmed. Saved with her case only when she sends it. */
export interface VoiceClip {
  audio: Blob;
  lang: Language;
  seconds: number;
  transcript: string;
}

interface Props {
  t: Dictionary['voice'];
  locale: Language;
  /** Called only when she presses "Use this text", with the recording it came from. */
  onText: (text: string, clip: VoiceClip | null) => void;
  /** Label of the start button (defaults to t.start). */
  label?: string;
  className?: string;
  /** Large button for the "tell your story" entry point. */
  big?: boolean;
  /** Language to start with (she can change it). */
  initialLang?: Language;
  /** Replaces t.explainBody, e.g. where nothing is saved. */
  explainBody?: string;
}

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  for (const type of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return undefined;
}

/**
 * Mic → speech-to-text → editable transcript. Audio lives only in memory; nothing is
 * sent anywhere until she stops recording, and nothing reaches the form until she
 * confirms the text. Quick Exit stops the mic and drops the audio.
 */
export function VoiceRecorder({ t, locale, onText, label, className, big, initialLang, explainBody }: Props) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [seconds, setSeconds] = useState(0);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [lang, setLang] = useState<Language>(initialLang ?? (locale === 'en' ? 'am' : locale));
  const [explained, setExplained] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const discardRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastAudioRef = useRef<{ blob: Blob; seconds: number } | null>(null);
  const secondsRef = useRef(0);

  const releaseMic = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const dropEverything = useCallback(() => {
    discardRef.current = true;
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    recorderRef.current = null;
    chunksRef.current = [];
    lastAudioRef.current = null;
    releaseMic();
  }, [releaseMic]);

  // Quick Exit, leaving the page or unmounting: stop the mic, throw the audio away.
  useEffect(() => {
    window.addEventListener('safeher:quick-exit', dropEverything);
    window.addEventListener('pagehide', dropEverything);
    return () => {
      window.removeEventListener('safeher:quick-exit', dropEverything);
      window.removeEventListener('pagehide', dropEverything);
      dropEverything();
    };
  }, [dropEverything]);

  async function transcribe(blob: Blob) {
    setPhase('transcribing');
    try {
      const form = new FormData();
      form.append('audio', blob); // the server picks a file name from the type
      form.append('lang', lang);
      const res = await fetch('/api/stt', { method: 'POST', body: form });
      const json = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!res.ok || !json.text) {
        setError(res.ok || json.error === 'empty' ? t.empty : t.failed);
        setPhase('idle');
        return;
      }
      setText(json.text);
      setPhase('review');
    } catch {
      setError(t.failed);
      setPhase('idle');
    }
  }

  async function startRecording() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError(t.blocked);
      setPhase('idle');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      });
      streamRef.current = stream;
      const mimeType = pickMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorderRef.current = recorder;
      chunksRef.current = [];
      discardRef.current = false;
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        releaseMic();
        const chunks = chunksRef.current;
        chunksRef.current = [];
        if (discardRef.current || chunks.length === 0) return;
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        lastAudioRef.current = { blob, seconds: secondsRef.current };
        void transcribe(blob);
      };
      recorder.start(1000);
      setSeconds(0);
      secondsRef.current = 0;
      setPhase('recording');
      timerRef.current = setInterval(() => {
        secondsRef.current += 1;
        setSeconds((s) => {
          if (s + 1 >= MAX_SECONDS) {
            setError(t.maxReached);
            if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      releaseMic();
      setError(t.blocked);
      setPhase('idle');
    }
  }

  function stop() {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  }

  function discard() {
    dropEverything();
    setPhase('idle');
    setSeconds(0);
  }

  function begin() {
    setError(null);
    if (explained) void startRecording();
    else setPhase('explain');
  }

  const mmss = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

  if (phase === 'idle') {
    return (
      <div className={className}>
        <button
          type="button"
          onClick={begin}
          className={cn(
            'inline-flex items-center gap-2 rounded-2xl font-semibold transition-opacity hover:opacity-90',
            big
              ? 'h-14 w-full justify-center bg-brand px-6 text-lg text-brand-fg'
              : 'h-10 border border-line bg-surface px-3.5 text-sm text-ink hover:bg-surface-muted',
          )}
        >
          <Mic className={big ? 'h-6 w-6' : 'h-4 w-4'} aria-hidden="true" />
          {label ?? t.start}
        </button>
        {error && (
          <p role="alert" className="mt-2 text-sm text-sos">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className={cn('rounded-3xl border border-line bg-surface-muted p-4', className)}>
      {phase === 'explain' && (
        <div>
          <h3 className="font-semibold text-ink">{t.explainTitle}</h3>
          <p className="mt-1 text-sm text-ink-muted">{explainBody ?? t.explainBody}</p>
          <label className="mt-3 block text-sm font-medium text-ink">
            {t.language}
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as Language)}
              className="mt-1 block h-11 w-full rounded-2xl border border-line bg-surface px-3 text-base"
            >
              {VOICE_LANGS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setExplained(true);
                void startRecording();
              }}
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-brand px-4 font-semibold text-brand-fg hover:opacity-90"
            >
              <Mic className="h-5 w-5" aria-hidden="true" />
              {t.allow}
            </button>
            <button
              type="button"
              onClick={() => setPhase('idle')}
              className="inline-flex h-11 items-center rounded-2xl border border-line bg-surface px-4 font-semibold text-ink"
            >
              {t.cancel}
            </button>
          </div>
        </div>
      )}

      {phase === 'recording' && (
        <div className="flex flex-col items-center gap-3 py-2 text-center">
          <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-sos-soft">
            <span className="absolute inset-0 animate-ping rounded-full bg-sos/20" aria-hidden="true" />
            <Mic className="h-7 w-7 text-sos" aria-hidden="true" />
          </span>
          <p className="font-semibold text-ink" role="status" aria-live="polite">
            {t.recording} · <span className="tabular-nums">{mmss}</span>
            <span className="text-ink-muted"> / 3:00</span>
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={stop}
              className="inline-flex h-12 items-center gap-2 rounded-2xl bg-brand px-5 font-semibold text-brand-fg hover:opacity-90"
            >
              <Square className="h-4 w-4" aria-hidden="true" />
              {t.stop}
            </button>
            <button
              type="button"
              onClick={discard}
              className="inline-flex h-12 items-center gap-2 rounded-2xl border border-line bg-surface px-5 font-semibold text-ink"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {t.discard}
            </button>
          </div>
        </div>
      )}

      {phase === 'transcribing' && (
        <p className="flex items-center justify-center gap-2 py-6 text-ink-muted" role="status">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          {t.transcribing}
        </p>
      )}

      {phase === 'review' && (
        <div>
          <h3 className="font-semibold text-ink">{t.reviewTitle}</h3>
          <p className="mt-1 text-xs text-ink-muted">{t.reviewHint}</p>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={5}
            lang={lang}
            className="mt-2 block w-full rounded-2xl border border-line bg-surface p-3 text-base text-ink focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-brand/30"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!text.trim()}
              onClick={() => {
                const last = lastAudioRef.current;
                const clean = text.trim();
                onText(clean, last ? { audio: last.blob, lang, seconds: last.seconds, transcript: clean } : null);
                lastAudioRef.current = null;
                setText('');
                setPhase('idle');
              }}
              className="inline-flex h-11 items-center rounded-2xl bg-brand px-4 font-semibold text-brand-fg hover:opacity-90 disabled:opacity-50"
            >
              {t.useText}
            </button>
            <button
              type="button"
              onClick={() => {
                setText('');
                void startRecording();
              }}
              className="inline-flex h-11 items-center gap-1.5 rounded-2xl border border-line bg-surface px-4 font-semibold text-ink"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {t.recordAgain}
            </button>
            <button
              type="button"
              onClick={() => {
                lastAudioRef.current = null;
                setText('');
                setPhase('idle');
              }}
              className="inline-flex h-11 items-center gap-1.5 rounded-2xl border border-line bg-surface px-4 font-semibold text-ink"
            >
              <Keyboard className="h-4 w-4" aria-hidden="true" />
              {t.typeInstead}
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2 text-sm text-sos">
          {error}
        </p>
      )}
    </div>
  );
}
