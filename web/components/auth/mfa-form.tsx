'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MFA_API } from '@/lib/mfa';

export const MFA_TEXT = {
  title: 'Check your email',
  lead: 'Staff accounts can open survivor cases, so we also check your email. We sent a 6-digit code to your work email address. It can take a minute to arrive.',
  codeLabel: '6-digit code',
  submit: 'Verify',
  busy: 'Checking…',
  resend: 'Send a new code',
  resendIn: (s: number) => `Send a new code in ${s}s`,
  sending: 'Sending the code…',
  devHint: 'Development: the code 000000 always works.',
  wrong: 'That code is not correct or has expired. Try the newest code.',
  tooMany: 'Too many tries. Wait a few minutes, then send a new code.',
  failed: 'Could not send the code. Check your connection and try again.',
};

const RESEND_SECONDS = 60;

/**
 * Second sign-in step for staff: a 6-digit code emailed by Supabase Auth.
 * `getToken` is for the dashboard (bearer token); the website uses its cookie session.
 */
export function MfaForm({ getToken, onDone }: { getToken?: () => Promise<string | null>; onDone: () => void }) {
  const [code, setCode] = useState('');
  const [sending, setSending] = useState(true);
  const [busy, setBusy] = useState(false);
  const [dev, setDev] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const sentOnce = useRef(false);

  const call = useCallback(
    async (body: object) => {
      const token = getToken ? await getToken() : null;
      return fetch(MFA_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(body),
        cache: 'no-store',
      });
    },
    [getToken],
  );

  const send = useCallback(async () => {
    setSending(true);
    setError(null);
    try {
      const res = await call({ action: 'send' });
      const data = (await res.json().catch(() => ({}))) as { dev?: boolean };
      if (!res.ok) setError(res.status === 429 ? MFA_TEXT.tooMany : MFA_TEXT.failed);
      setDev(!!data.dev);
      setWait(RESEND_SECONDS);
    } catch {
      setError(MFA_TEXT.failed);
    } finally {
      setSending(false);
    }
  }, [call]);

  // Send the first code once when the step opens.
  useEffect(() => {
    if (sentOnce.current) return;
    sentOnce.current = true;
    void send();
  }, [send]);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await call({ action: 'verify', code });
      if (res.ok) {
        onDone();
        return;
      }
      setError(res.status === 429 ? MFA_TEXT.tooMany : MFA_TEXT.wrong);
    } catch {
      setError(MFA_TEXT.failed);
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <h2 className="flex items-center gap-2 font-semibold text-ink">
          <Mail className="h-4 w-4" aria-hidden="true" />
          {MFA_TEXT.title}
        </h2>
        <p className="mt-1 text-sm text-ink-muted">{MFA_TEXT.lead}</p>
        {dev && <p className="mt-2 rounded-xl bg-lavender-soft px-3 py-1.5 text-xs text-ink">{MFA_TEXT.devHint}</p>}
      </div>
      <label className="block">
        <span className="mb-1.5 block text-xs font-semibold text-ink-muted">{MFA_TEXT.codeLabel}</span>
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          className="h-11 w-full rounded-2xl border border-line bg-canvas px-3.5 text-center font-mono text-lg tracking-[0.4em] text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/25"
        />
      </label>
      {error && (
        <p role="alert" className="rounded-2xl bg-sos-soft px-3 py-2 text-sm text-sos">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={busy || code.length !== 6}>
        {busy ? MFA_TEXT.busy : MFA_TEXT.submit}
      </Button>
      <button
        type="button"
        onClick={() => void send()}
        disabled={sending || wait > 0}
        className="flex min-h-11 w-full items-center justify-center gap-2 text-sm font-medium text-brand disabled:text-ink-muted"
      >
        {sending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {sending ? MFA_TEXT.sending : wait > 0 ? MFA_TEXT.resendIn(wait) : MFA_TEXT.resend}
      </button>
    </form>
  );
}
