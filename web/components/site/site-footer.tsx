import Link from 'next/link';
import { Phone } from 'lucide-react';
import { ThemeToggle } from '@/components/theme-toggle';
import { getT } from '@/lib/i18n/server';
import { LanguageSwitcher } from './language-switcher';

export async function SiteFooter() {
  const { locale, t } = await getT();
  return (
    <footer className="mt-16 border-t border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p className="text-sm text-ink">{t.footer.tagline}</p>
          <p className="flex items-center gap-1.5 text-sm font-medium text-sos">
            <Phone className="h-4 w-4" aria-hidden="true" />
            {t.footer.emergency}
          </p>
          <p className="flex gap-4 pt-1 text-sm text-ink-muted">
            <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">
              {t.footer.privacy}
            </Link>
            <Link href="/terms" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">
              {t.footer.terms}
            </Link>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <LanguageSwitcher locale={locale} label={t.nav.language} />
          <ThemeToggle t={t.footer.theme} />
        </div>
      </div>
    </footer>
  );
}
