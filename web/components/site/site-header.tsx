import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { getSession } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { isStaffRole } from '@/lib/types';
import { LanguageSwitcher } from './language-switcher';
import { MainNav } from './main-nav';
import { NotificationBell } from './notification-bell';
import { QuickExitButton } from './quick-exit';

export async function SiteHeader() {
  const [{ locale, t }, session] = await Promise.all([getT(), getSession()]);
  const isStaff = isStaffRole(session?.profile?.role);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/90 backdrop-blur">
      <div className="relative mx-auto flex h-16 max-w-6xl items-center gap-2 px-4">
        <Link href="/" className="mr-auto flex items-center gap-2" aria-label="SafeHer">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="hidden text-lg font-semibold tracking-tight text-ink sm:inline">SafeHer</span>
        </Link>

        <MainNav t={t} loggedIn={!!session} isStaff={isStaff} role={session?.profile?.role ?? null} />

        {session && <NotificationBell userId={session.userId} isStaff={isStaff} t={t.notifications} />}
        <span className="hidden sm:inline-flex">
          <LanguageSwitcher locale={locale} label={t.nav.language} />
        </span>
        <QuickExitButton label={t.quickExit.label} hint={t.quickExit.hint} />
      </div>
    </header>
  );
}
