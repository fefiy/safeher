'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { MailCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FormError, Hint, Input, Label, Select } from '@/components/ui/field';
import { LANGUAGES, type Dictionary } from '@/lib/i18n/dictionaries';
import { createClient } from '@/lib/supabase/client';
import type { Language } from '@/lib/types';

export function SignupForm({ t, locale }: { t: Dictionary['auth']; locale: Language }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    const fullName = String(form.get('full_name')).trim();
    const email = String(form.get('email')).trim();
    const password = String(form.get('password'));
    const language = String(form.get('language')) as Language;

    if (!fullName) return setError(t.errorName);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError(t.errorEmail);
    if (password.length < 8) return setError(t.errorShortPassword);
    if (form.get('adult') !== 'on') return setError(t.errorAdult);

    setLoading(true);
    const { data, error: signUpError } = await createClient().auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, language },
        emailRedirectTo: `${window.location.origin}/auth/confirm?next=/my-cases`,
      },
    });
    setLoading(false);

    if (signUpError) {
      // Never show Supabase's technical message (e.g. "Invalid API key") to her.
      const msg = signUpError.message.toLowerCase();
      setError(
        signUpError.status === 429 || msg.includes('rate limit')
          ? t.errorTooMany
          : msg.includes('already') || msg.includes('exists')
            ? t.errorExists
            : msg.includes('email') && msg.includes('invalid')
              ? t.errorEmail
              : t.errorGeneric,
      );
      return;
    }
    document.cookie = `lang=${language}; path=/; max-age=31536000; samesite=lax`;

    if (data.session) {
      // Email confirmation is off: she is logged in already.
      router.replace('/my-cases');
      router.refresh();
    } else {
      setCheckEmail(true);
    }
  }

  if (checkEmail) {
    return (
      <div className="text-center">
        <MailCheck className="mx-auto h-10 w-10 text-mint" aria-hidden="true" />
        <h2 className="mt-3 text-lg font-semibold text-ink">{t.checkEmailTitle}</h2>
        <p className="mt-1 text-sm text-ink-muted">{t.checkEmailBody}</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <FormError>{error}</FormError>
      <div>
        <Label htmlFor="full_name">{t.fullName}</Label>
        <Input id="full_name" name="full_name" autoComplete="name" required className="mt-1.5" />
        <Hint>{t.fullNameHint}</Hint>
      </div>
      <div>
        <Label htmlFor="email">{t.email}</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required className="mt-1.5" />
        <Hint>{t.emailHint}</Hint>
      </div>
      <div>
        <Label htmlFor="password">{t.password}</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          className="mt-1.5"
        />
        <Hint>{t.passwordHint}</Hint>
      </div>
      <div>
        <Label htmlFor="language">{t.language}</Label>
        <Select id="language" name="language" defaultValue={locale} className="mt-1.5">
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </Select>
      </div>
      <div className="rounded-2xl bg-surface-muted p-4">
        <label className="flex items-start gap-3 text-sm text-ink">
          <input type="checkbox" name="adult" className="mt-0.5 h-5 w-5 shrink-0 accent-brand" />
          <span>
            <span className="font-medium">{t.adult}</span>
            <span className="mt-0.5 block text-xs text-ink-muted">{t.adultHint}</span>
          </span>
        </label>
        <Link href="/under-18" className="mt-2 inline-block text-sm font-medium text-brand hover:underline">
          {t.under18Link} →
        </Link>
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={loading}>
        {loading ? t.loading : t.signupButton}
      </Button>
      <p className="text-center text-sm text-ink-muted">
        {t.haveAccount}{' '}
        <Link href="/login" className="font-medium text-brand hover:underline">
          {t.loginButton}
        </Link>
      </p>
    </form>
  );
}
