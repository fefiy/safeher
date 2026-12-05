'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormError, FormNotice, Hint, Input, Label, Select } from '@/components/ui/field';
import { LANGUAGES, type Dictionary } from '@/lib/i18n/dictionaries';
import { createClient } from '@/lib/supabase/client';

interface Initial {
  full_name: string;
  language: string;
  safe_contact: string;
}

export function AccountForm({
  userId,
  initial,
  canEmail,
  t,
}: {
  userId: string;
  initial: Initial;
  /** False for username accounts: there is no email to contact. */
  canEmail: boolean;
  t: Dictionary;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const update = {
      full_name: String(form.get('full_name')).trim(),
      language: String(form.get('language')),
      safe_contact: String(form.get('safe_contact')),
    };
    setStatus('saving');
    const { error } = await createClient().from('profiles').update(update).eq('id', userId);
    if (error) return setStatus('error');
    document.cookie = `lang=${update.language}; path=/; max-age=31536000; samesite=lax`;
    setStatus('saved');
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {status === 'saved' && <FormNotice>{t.account.saved}</FormNotice>}
      {status === 'error' && <FormError>{t.auth.errorGeneric}</FormError>}
      <div>
        <Label htmlFor="full_name">{t.auth.fullName}</Label>
        <Input
          id="full_name"
          name="full_name"
          defaultValue={initial.full_name}
          required
          className="mt-1.5"
        />
      </div>
      <div>
        <Label htmlFor="language">{t.auth.language}</Label>
        <Select id="language" name="language" defaultValue={initial.language} className="mt-1.5">
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </Select>
      </div>
      {canEmail ? (
        <fieldset>
          <legend className="text-sm font-medium text-ink">{t.account.safeContact}</legend>
          <div className="mt-2 space-y-2">
            {(['in_app_only', 'email_ok'] as const).map((v) => (
              <label
                key={v}
                className="flex items-center gap-3 rounded-2xl border border-line px-4 py-3 text-sm text-ink"
              >
                <input
                  type="radio"
                  name="safe_contact"
                  value={v}
                  defaultChecked={initial.safe_contact === v}
                  className="h-4 w-4 accent-brand"
                />
                {v === 'in_app_only' ? t.account.inAppOnly : t.account.emailOk}
              </label>
            ))}
          </div>
          <Hint>{t.account.safeContactHint}</Hint>
        </fieldset>
      ) : (
        <input type="hidden" name="safe_contact" value="in_app_only" />
      )}
      <Button type="submit" disabled={status === 'saving'}>
        {status === 'saving' ? t.auth.loading : t.account.save}
      </Button>
    </form>
  );
}

export function DeleteAccount({ t }: { t: Dictionary['account'] }) {
  const router = useRouter();
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  async function onDelete() {
    setLoading(true);
    const res = await fetch('/api/account/delete', { method: 'POST' });
    if (!res.ok) {
      setLoading(false);
      setError(true);
      return;
    }
    await fetch('/api/staff-2fa', { method: 'DELETE' }).catch(() => undefined);
    await createClient().auth.signOut();
    router.replace('/');
    router.refresh();
  }

  return (
    <div className="rounded-3xl border border-sos/30 bg-sos-soft/40 p-6">
      <h2 className="font-semibold text-ink">{t.deleteTitle}</h2>
      <p className="mt-1 text-sm text-ink-muted">{t.deleteBody}</p>
      {error && <p className="mt-3 text-sm text-sos">Error</p>}
      <label className="mt-4 flex items-center gap-3 text-sm text-ink">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          className="h-4 w-4 accent-sos"
        />
        {t.deleteConfirm}
      </label>
      <Button variant="sos" className="mt-4" disabled={!confirmed || loading} onClick={onDelete}>
        {t.deleteButton}
      </Button>
    </div>
  );
}
