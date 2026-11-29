'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useState } from 'react';
import { Inbox, LogOut, Radio, Scale, ShieldAlert } from 'lucide-react';
import { ThemeToggle } from '@/components/theme-toggle';
import { source } from '@/lib/dashboard/source';
import type { StaffProfile } from '@/lib/dashboard/types';
import { cn } from '@/lib/utils';

const StaffContext = createContext<StaffProfile | null>(null);
export const useStaff = () => useContext(StaffContext);

const CASEWORKER_NAV = [
  { href: '/dashboard/reports', label: 'Cases', Icon: Inbox },
  { href: '/dashboard/alerts', label: 'Live alerts', Icon: Radio },
];
const LAWYER_NAV = [{ href: '/dashboard/questions', label: 'Legal questions', Icon: Scale }];

/** Lawyers see only legal questions; caseworkers see cases and alerts; demo shows everything. */
function navFor(staff: StaffProfile) {
  if (source.mode === 'demo') return [...CASEWORKER_NAV, ...LAWYER_NAV];
  return staff.role === 'lawyer' ? LAWYER_NAV : CASEWORKER_NAV;
}

export function homeFor(staff: StaffProfile | null): string {
  return staff?.role === 'lawyer' && source.mode !== 'demo' ? '/dashboard/questions' : '/dashboard/reports';
}

/** Signed-in frame for every dashboard page. Sends signed-out visitors to the login page. */
export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [staff, setStaff] = useState<StaffProfile | null | undefined>(undefined);
  const isLogin = pathname === '/dashboard/login';

  useEffect(() => {
    if (isLogin) return;
    let alive = true;
    source
      .me()
      .then((me) => {
        if (!alive) return;
        setStaff(me);
        if (!me) router.replace('/dashboard/login');
        else if (!navFor(me).some((n) => pathname.startsWith(n.href))) router.replace(homeFor(me));
      })
      .catch(() => alive && router.replace('/dashboard/login'));
    return () => {
      alive = false;
    };
  }, [isLogin, router, pathname]);

  if (isLogin) return <>{children}</>;

  if (!staff) {
    return (
      <div className="grid min-h-screen place-items-center" aria-busy="true">
        <div className="size-8 animate-spin rounded-full border-2 border-line border-t-brand" aria-label="Loading" />
      </div>
    );
  }

  const NAV = navFor(staff);

  const signOut = async () => {
    await source.signOut();
    router.replace('/dashboard/login');
  };

  return (
    <StaffContext.Provider value={staff}>
      <div className="min-h-screen lg:grid lg:grid-cols-[260px_1fr]">
        <aside className="hidden border-r border-line bg-surface lg:flex lg:flex-col">
          <Brand href={homeFor(staff)} />
          <nav className="flex-1 space-y-1 px-3" aria-label="Dashboard">
            {NAV.map(({ href, label, Icon }) => {
              const active = pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition-colors',
                    active ? 'bg-brand-soft text-ink' : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
                  )}
                >
                  <Icon className={cn('size-4', active && 'text-brand')} aria-hidden />
                  {label}
                </Link>
              );
            })}
          </nav>
          <div className="space-y-3 border-t border-line p-4">
            <StaffCard staff={staff} />
            <ThemeToggle />
            <button
              type="button"
              onClick={signOut}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-medium text-ink-muted hover:bg-surface-muted hover:text-ink"
            >
              <LogOut className="size-4" aria-hidden /> Sign out
            </button>
          </div>
        </aside>

        {/* Phone / tablet header */}
        <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <Brand compact href={homeFor(staff)} />
            <button
              type="button"
              onClick={signOut}
              aria-label="Sign out"
              className="rounded-xl p-2 text-ink-muted hover:bg-surface-muted"
            >
              <LogOut className="size-4" aria-hidden />
            </button>
          </div>
          <nav className="flex gap-1 px-3 pb-2" aria-label="Dashboard">
            {NAV.map(({ href, label, Icon }) => {
              const active = pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium',
                    active ? 'bg-brand-soft text-ink' : 'text-ink-muted',
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                  {label}
                </Link>
              );
            })}
          </nav>
        </header>

        <main className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          {source.mode === 'demo' ? (
            <p className="mb-5 rounded-2xl bg-lavender-soft px-4 py-2.5 text-xs text-ink">
              <strong className="font-semibold">Demo mode</strong> — made-up cases, nothing is saved. Set{' '}
              <code className="font-mono">DASHBOARD_DEMO=false</code> and Supabase keys to use real data.
            </p>
          ) : null}
          {children}
        </main>
      </div>
    </StaffContext.Provider>
  );
}

function Brand({ compact = false, href }: { compact?: boolean; href: string }) {
  return (
    <Link href={href} className={cn('flex items-center gap-2.5', !compact && 'px-6 py-6')}>
      <span className="flex size-9 items-center justify-center rounded-2xl bg-brand text-brand-fg">
        <ShieldAlert className="size-5" aria-hidden />
      </span>
      <span>
        <span className="block text-sm font-bold leading-tight text-ink">SafeHer</span>
        <span className="block text-[11px] leading-tight text-ink-muted">Staff dashboard</span>
      </span>
    </Link>
  );
}

function StaffCard({ staff }: { staff: StaffProfile }) {
  return (
    <div className="rounded-2xl bg-surface-muted px-3 py-2.5">
      <p className="truncate text-xs font-semibold text-ink">{staff.serviceName ?? 'No service assigned'}</p>
      <p className="truncate text-[11px] text-ink-muted">{staff.email}</p>
    </div>
  );
}
