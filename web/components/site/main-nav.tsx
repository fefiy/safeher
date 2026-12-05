'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Menu, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { SERVICE_CATEGORY_SLUGS, type ServiceCategorySlug, type UserRole } from '@/lib/types';
import { cn } from '@/lib/utils';

const CATEGORY_SLUGS = Object.keys(SERVICE_CATEGORY_SLUGS) as ServiceCategorySlug[];

interface Props {
  t: Dictionary;
  loggedIn: boolean;
  isStaff: boolean;
  role: UserRole | null;
}

/** Each staff role's own pages (docs/hackathon/00-shared-contract.md). */
function staffLinks(role: UserRole | null, t: Dictionary): Array<{ href: string; label: string }> {
  const cases = { href: '/portal', label: t.nav.cases };
  const org = { href: '/org', label: t.nav.organisation };
  const orgs = { href: '/admin/orgs', label: t.nav.organisations };
  const review = { href: '/admin/services', label: t.nav.servicesToReview };
  switch (role) {
    case 'case_manager':
    case 'frontline':
    case 'org_admin':
      return [cases];
    case 'provider':
      return [org];
    case 'coordinator':
      return [orgs, review];
    case 'sysadmin':
      // The system admin runs the platform; cases belong to case admins.
      return [{ href: '/admin', label: t.nav.admin }, orgs, review, { href: '/admin/stats', label: t.nav.stats }];
    default:
      return [];
  }
}

function NavLink({
  href,
  children,
  onClick,
}: {
  href: string;
  children: React.ReactNode;
  onClick?: () => void;
}) {
  const pathname = usePathname();
  const active = pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium transition-colors hover:bg-surface-muted hover:text-ink',
        active ? 'text-brand' : 'text-ink-muted',
      )}
    >
      {children}
    </Link>
  );
}

function ServicesMenu({ t, onNavigate }: { t: Dictionary; onNavigate?: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-sm font-medium text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
      >
        {t.nav.services}
        <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <div className="absolute left-0 z-50 mt-2 w-72 rounded-2xl border border-line bg-surface p-2 shadow-lg">
          {CATEGORY_SLUGS.map((slug) => (
            <Link
              key={slug}
              href={`/services/${slug}`}
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className="block rounded-xl px-3 py-2 transition-colors hover:bg-surface-muted"
            >
              <span className="block text-sm font-medium text-ink">{t.categories[slug]}</span>
              <span className="block text-xs text-ink-muted">{t.categoryHints[slug]}</span>
            </Link>
          ))}
          <Link
            href="/services"
            onClick={() => {
              setOpen(false);
              onNavigate?.();
            }}
            className="mt-1 block rounded-xl border-t border-line px-3 py-2 text-sm font-medium text-brand hover:bg-surface-muted"
          >
            {t.nav.allServices} →
          </Link>
        </div>
      )}
    </div>
  );
}

function AccountLinks({ t, loggedIn, isStaff, role, onNavigate }: Props & { onNavigate?: () => void }) {
  const router = useRouter();
  if (!loggedIn) {
    return (
      <Link
        href="/login"
        onClick={onNavigate}
        className="rounded-xl px-3 py-2 text-sm font-medium text-ink-muted hover:bg-surface-muted hover:text-ink"
      >
        {t.nav.login}
      </Link>
    );
  }
  return (
    <>
      {isStaff ? (
        staffLinks(role, t).map((l) => (
          <NavLink key={l.href} href={l.href} onClick={onNavigate}>
            {l.label}
          </NavLink>
        ))
      ) : (
        <NavLink href="/my-cases" onClick={onNavigate}>
          {t.nav.myCases}
        </NavLink>
      )}
      <NavLink href="/account" onClick={onNavigate}>
        {t.nav.account}
      </NavLink>
      <button
        type="button"
        onClick={async () => {
          await fetch('/api/staff-2fa', { method: 'DELETE' }).catch(() => undefined);
          await createClient().auth.signOut();
          onNavigate?.();
          router.push('/');
          router.refresh();
        }}
        className="rounded-xl px-3 py-2 text-left text-sm font-medium text-ink-muted hover:bg-surface-muted hover:text-ink"
      >
        {t.nav.logout}
      </button>
    </>
  );
}

export function MainNav(props: Props) {
  const { t, isStaff } = props;
  const [mobileOpen, setMobileOpen] = useState(false);
  const close = () => setMobileOpen(false);

  const getHelp = !isStaff && (
    <Link
      href="/referral/new"
      onClick={close}
      className="inline-flex h-10 items-center justify-center rounded-2xl bg-brand px-4 text-sm font-semibold text-brand-fg shadow-sm transition-opacity hover:opacity-90"
    >
      {t.nav.createReferral}
    </Link>
  );

  return (
    <>
      {/* Desktop */}
      <nav aria-label="Main" className="hidden items-center gap-1 xl:flex">
        {!isStaff && (
          <>
            <NavLink href="/about">{t.nav.about}</NavLink>
            <NavLink href="/journey">{t.nav.journey}</NavLink>
            <ServicesMenu t={t} />
            <NavLink href="/rights">{t.nav.rights}</NavLink>
            <NavLink href="/assist">{t.nav.assist}</NavLink>
          </>
        )}
        <AccountLinks {...props} />
        <span className="ml-1">{getHelp}</span>
      </nav>

      {/* Mobile and tablet: Get help stays visible next to the menu button */}
      {getHelp && <span className="hidden sm:inline-flex xl:hidden">{getHelp}</span>}
      <button
        type="button"
        onClick={() => setMobileOpen((o) => !o)}
        aria-expanded={mobileOpen}
        aria-label={t.nav.menu}
        className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-line bg-surface text-ink xl:hidden"
      >
        {mobileOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
      </button>
      {mobileOpen && (
        <nav
          aria-label="Main"
          className="absolute inset-x-0 top-full z-40 flex flex-col gap-1 border-b border-line bg-surface px-4 pb-4 pt-2 shadow-lg xl:hidden"
        >
          {getHelp && <div className="flex flex-col sm:hidden">{getHelp}</div>}
          {!isStaff && (
            <>
              <NavLink href="/about" onClick={close}>{t.nav.about}</NavLink>
              <NavLink href="/journey" onClick={close}>{t.nav.journey}</NavLink>
              <ServicesMenu t={t} onNavigate={close} />
              <NavLink href="/rights" onClick={close}>{t.nav.rights}</NavLink>
              <NavLink href="/assist" onClick={close}>{t.nav.assist}</NavLink>
            </>
          )}
          <AccountLinks {...props} onNavigate={close} />
        </nav>
      )}
    </>
  );
}
