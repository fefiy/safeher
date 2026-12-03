'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Languages } from 'lucide-react';
import { LANGUAGES } from '@/lib/i18n/dictionaries';
import type { Language } from '@/lib/types';

export function LanguageSwitcher({ locale, label }: { locale: Language; label: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <label className="relative inline-flex h-10 items-center gap-1.5 rounded-2xl border border-line bg-surface px-2.5 text-sm text-ink focus-within:ring-2 focus-within:ring-brand">
      <Languages className="h-4 w-4 text-ink-muted" aria-hidden="true" />
      <span className="sr-only">{label}</span>
      <select
        value={locale}
        disabled={pending}
        onChange={(e) => {
          document.cookie = `lang=${e.target.value}; path=/; max-age=31536000; samesite=lax`;
          startTransition(() => router.refresh());
        }}
        className="h-full cursor-pointer appearance-none bg-transparent pr-1 text-sm outline-none"
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}
