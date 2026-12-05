'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormError, FormNotice, Hint, Input, Label } from '@/components/ui/field';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { createClient } from '@/lib/supabase/client';

export function ResetForm({ t }: { t: Dictionary['auth'] }) {
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get('password'));
    if (password.length < 8) return setError(t.errorShortPassword);
    setLoading(true);
    const { error: updateError } = await createClient().auth.updateUser({ password });
    setLoading(false);
    // Plain message, never Supabase's technical text.
    if (updateError) return setError(updateError.status === 429 ? t.errorTooMany : t.errorGeneric);
    setDone(true);
  }

  if (done) {
    return (
      <div className="space-y-4">
        <FormNotice>{t.resetDone}</FormNotice>
        <Link href="/my-cases" className="block text-center text-sm font-medium text-brand hover:underline">
          →
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <FormError>{error}</FormError>
      <div>
        <Label htmlFor="password">{t.newPassword}</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" required className="mt-1.5" />
        <Hint>{t.passwordHint}</Hint>
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={loading}>
        {loading ? t.loading : t.resetButton}
      </Button>
    </form>
  );
}
