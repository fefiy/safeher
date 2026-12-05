'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormError, Hint, Input, Label, Select } from '@/components/ui/field';
import { LANGUAGES, type Dictionary } from '@/lib/i18n/dictionaries';
import { createClient } from '@/lib/supabase/client';
import type { Language } from '@/lib/types';
import { isValidUsername, normalizeUsername, usernameToEmail } from '@/lib/username';

export function SignupForm({ t, locale }: { t: Dictionary['auth']; locale: Language }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    const fullName = String(form.get('full_name')).trim();
    const username = normalizeUsername(String(form.get('username')));
    const password = String(form.get('password'));
    const language = String(form.get('language')) as Language;

    if (!fullName) return setError(t.errorName);
    if (!isValidUsername(username)) return setError(t.errorUsername);
    if (password.length < 8) return setError(t.errorShortPassword);
    if (form.get('adult') !== 'on') return setError(t.errorAdult);

    setLoading(true);
    // The account is made on the server, so no email is ever needed or sent.
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, fullName, language, adult: true }),
    }).catch(() => null);
    if (!res?.ok) {
      setLoading(false);
      setError(
        res?.status === 409
          ? t.errorUsernameTaken
          : res?.status === 429
            ? t.errorTooMany
            : res?.status === 400
              ? t.errorShortPassword
              : t.errorGeneric,
      );
      return;
    }

    const { error: signInError } = await createClient().auth.signInWithPassword({
      email: usernameToEmail(username),
      password,
    });
    if (signInError) {
      setLoading(false);
      router.replace('/login');
      return;
    }
    document.cookie = `lang=${language}; path=/; max-age=31536000; samesite=lax`;
    router.replace('/my-cases');
    router.refresh();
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
        <Label htmlFor="username">{t.username}</Label>
        <Input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          minLength={3}
          maxLength={30}
          required
          className="mt-1.5"
        />
        <Hint>{t.usernameHint}</Hint>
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
        <Hint>
          {t.passwordHint} {t.passwordNoReset}
        </Hint>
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
        <Link
          href="/under-18"
          className="mt-2 inline-block text-sm font-medium text-brand hover:underline"
        >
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
