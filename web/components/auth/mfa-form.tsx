'use client';

import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { KeyRound, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const MFA_TEXT = {
  enrollTitle: 'Set up two-step sign-in',
  enrollLead:
    'Staff accounts can open survivor cases, so a password alone is not enough. Scan this code with an authenticator app (Google Authenticator, Microsoft Authenticator, Aegis…), then type the 6-digit code it shows.',
  secretLabel: 'Can’t scan? Type this key instead:',
  verifyTitle: 'Enter your authenticator code',
  verifyLead: 'Open your authenticator app and type the 6-digit code for SafeHer.',
  codeLabel: '6-digit code',
  submit: 'Verify',
  busy: 'Checking…',
  wrong: 'That code is not correct or has expired. Try the newest code.',
  failed: 'Could not set up two-step sign-in. Check your connection and try again.',
};

type Step =
  | { kind: 'loading' }
  | { kind: 'enroll'; factorId: string; qr: string; secret: string }
  | { kind: 'verify'; factorId: string }
  | { kind: 'error' };

/**
 * TOTP two-step sign-in with Supabase Auth MFA. Enrols an authenticator the first time,
 * then asks for a code. Calls onDone once the session is at aal2.
 */
export function MfaForm({ client, onDone }: { client: SupabaseClient; onDone: () => void }) {
  const [step, setStep] = useState<Step>({ kind: 'loading' });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data, error: listError } = await client.auth.mfa.listFactors();
      if (listError) throw listError;
      const verified = data.totp.find((f) => f.status === 'verified');
      if (verified) {
        if (alive) setStep({ kind: 'verify', factorId: verified.id });
        return;
      }
      // Remove half-finished set-ups from earlier visits before starting a new one.
      for (const f of data.all.filter((f) => f.factor_type === 'totp' && f.status !== 'verified')) {
        await client.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data: enrolled, error: enrollError } = await client.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'SafeHer staff',
      });
      if (enrollError) throw enrollError;
      if (alive) setStep({ kind: 'enroll', factorId: enrolled.id, qr: enrolled.totp.qr_code, secret: enrolled.totp.secret });
    })().catch(() => alive && setStep({ kind: 'error' }));
    return () => {
      alive = false;
    };
  }, [client]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (step.kind !== 'enroll' && step.kind !== 'verify') return;
    setBusy(true);
    setError(null);
    const { error: verifyError } = await client.auth.mfa.challengeAndVerify({ factorId: step.factorId, code: code.trim() });
    if (verifyError) {
      setBusy(false);
      setError(MFA_TEXT.wrong);
      return;
    }
    onDone();
  }

  if (step.kind === 'loading') {
    return (
      <div className="grid place-items-center py-8" aria-busy="true">
        <Loader2 className="h-6 w-6 animate-spin text-ink-muted" aria-label="Loading" />
      </div>
    );
  }
  if (step.kind === 'error') {
    return (
      <p role="alert" className="rounded-2xl bg-sos-soft px-3 py-2 text-sm text-sos">
        {MFA_TEXT.failed}
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <h2 className="flex items-center gap-2 font-semibold text-ink">
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          {step.kind === 'enroll' ? MFA_TEXT.enrollTitle : MFA_TEXT.verifyTitle}
        </h2>
        <p className="mt-1 text-sm text-ink-muted">{step.kind === 'enroll' ? MFA_TEXT.enrollLead : MFA_TEXT.verifyLead}</p>
      </div>
      {step.kind === 'enroll' && (
        <div className="space-y-2">
          {/* Supabase returns the QR code as an SVG data URL. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={step.qr} alt="QR code for your authenticator app" className="mx-auto h-44 w-44 rounded-2xl bg-white p-2" />
          <p className="text-xs text-ink-muted">{MFA_TEXT.secretLabel}</p>
          <code className="block break-all rounded-xl bg-surface-muted px-3 py-2 font-mono text-xs text-ink">{step.secret}</code>
        </div>
      )}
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
    </form>
  );
}
