'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormError, Input, Label } from '@/components/ui/field';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { safeNext } from '@/lib/safe-redirect';
import { createClient } from '@/lib/supabase/client';
import { isStaffRole, type UserRole } from '@/lib/types';

export function LoginForm({ t, next }: { t: Dictionary['auth']; next: string | null }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    setLoading(true);
    const supabase = createClient();
    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email: String(form.get('email')).trim(),
      password: String(form.get('password')),
    });
    if (signInError || !data.user) {
      setLoading(false);
      const msg = signInError?.message.toLowerCase() ?? '';
      setError(msg.includes('confirm') ? t.errorNotConfirmed : msg.includes('invalid') ? t.errorInvalid : t.errorGeneric);
      return;
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', data.user.id)
      .maybeSingle<{ role: UserRole }>();
    const home = isStaffRole(profile?.role) ? '/portal' : '/my-cases';
    router.replace(safeNext(next, home));
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <FormError>{error}</FormError>
      <div>
        <Label htmlFor="email">{t.email}</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required className="mt-1.5" />
      </div>
      <div>
        <div className="flex items-center justify-between">
          <Label htmlFor="password">{t.password}</Label>
          <Link href="/forgot-password" className="text-xs font-medium text-brand hover:underline">
            {t.forgot}
          </Link>
        </div>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="mt-1.5"
        />
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={loading}>
        {loading ? t.loading : t.loginButton}
      </Button>
      <p className="text-center text-sm text-ink-muted">
        {t.noAccount}{' '}
        <Link href="/signup" className="font-medium text-brand hover:underline">
          {t.signupButton}
        </Link>
      </p>
    </form>
  );
}
