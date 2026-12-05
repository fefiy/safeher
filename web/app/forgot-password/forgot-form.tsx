'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormNotice, Input, Label } from '@/components/ui/field';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { createClient } from '@/lib/supabase/client';

export function ForgotForm({ t }: { t: Dictionary['auth'] }) {
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get('email')).trim();
    setLoading(true);
    await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/confirm?next=/reset-password`,
    });
    // Same message whether or not the account exists.
    setLoading(false);
    setSent(true);
  }

  if (sent) return <FormNotice>{t.forgotSent}</FormNotice>;

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <p className="rounded-2xl bg-surface-muted p-4 text-sm text-ink-muted">
        {t.forgotUsernameNote}
      </p>
      <div>
        <Label htmlFor="email">{t.email}</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className="mt-1.5"
        />
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={loading}>
        {loading ? t.loading : t.forgotButton}
      </Button>
    </form>
  );
}
