'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Loader2, Lock, ShieldAlert } from 'lucide-react';
import { MfaForm } from '@/components/auth/mfa-form';
import { homeFor } from '@/components/dashboard/Shell';
import { Button } from '@/components/ui/button';
import { sb } from '@/lib/dashboard/live';
import { source } from '@/lib/dashboard/source';

const ERRORS: Record<string, string> = {
  invalid: 'Email or password is not correct.',
  not_staff: 'This account is not linked to a service yet. Ask your SafeHer admin to add you.',
};

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needMfa, setNeedMfa] = useState(false);
  const demo = source.mode === 'demo';

  // Already signed in with a password but not yet with the emailed code.
  useEffect(() => {
    if (demo) return;
    source.me().catch((err: Error) => err.message === 'mfa' && setNeedMfa(true));
  }, [demo]);

  const finish = async () => router.replace(homeFor(await source.me()));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await source.signIn(email.trim(), password);
      await finish();
    } catch (err) {
      if ((err as Error).message === 'mfa') {
        setNeedMfa(true);
        setBusy(false);
        return;
      }
      setError(ERRORS[(err as Error).message] ?? 'Could not sign in. Check your connection and try again.');
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-brand text-brand-fg">
            <ShieldAlert className="size-6" aria-hidden />
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Caseworker sign in</h1>
          <p className="mt-1.5 text-sm text-ink-muted">You will see only the cases sent to your service.</p>
        </div>

        {needMfa ? (
          <div className="rounded-3xl border border-line bg-surface p-6">
            <MfaForm
              getToken={async () => (await sb().auth.getSession()).data.session?.access_token ?? null}
              onDone={() => void finish()}
            />
          </div>
        ) : (
        <form onSubmit={submit} className="space-y-4 rounded-3xl border border-line bg-surface p-6" noValidate>
          {demo ? (
            <p className="rounded-2xl bg-lavender-soft px-3 py-2 text-xs text-ink">
              Demo mode: any email and password will open the demo dashboard.
            </p>
          ) : null}
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-ink-muted">Work email</span>
            <input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11 w-full rounded-2xl border border-line bg-canvas px-3.5 text-sm text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/25"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-ink-muted">Password</span>
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11 w-full rounded-2xl border border-line bg-canvas px-3.5 text-sm text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/25"
            />
          </label>
          {error ? (
            <p role="alert" className="rounded-2xl bg-sos-soft px-3 py-2 text-sm text-sos">
              {error}
            </p>
          ) : null}
          <Button type="submit" size="lg" className="w-full" disabled={busy || (!demo && (!email || !password))}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            Sign in
          </Button>
        </form>
        )}

        <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs text-ink-muted">
          <Lock className="size-3.5" aria-hidden /> Survivor information is confidential. Never share it outside this dashboard.
        </p>
      </div>
    </main>
  );
}
