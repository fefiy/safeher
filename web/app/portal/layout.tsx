import Link from 'next/link';
import { Lock } from 'lucide-react';
import { requireStaff } from '@/lib/guards';
import { getT } from '@/lib/i18n/server';
import { isLawyer } from '@/lib/legal-questions';
import type { UserRole } from '@/lib/types';
import { DemoSwitcher } from './portal-client';

const NAV: Array<{ href: string; key: 'inbox' | 'intake' | 'org' | 'questions'; roles: UserRole[] | null; lawyer?: true }> = [
  { href: '/portal', key: 'inbox', roles: null },
  { href: '/portal/intake', key: 'intake', roles: ['case_manager'] },
  { href: '/portal/org', key: 'org', roles: ['org_admin'] },
  { href: '/portal/questions', key: 'questions', roles: null, lawyer: true },
];

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  // Case admins. Organisation staff come here only for Legal questions (lawyers); their other
  // /portal pages redirect to /org. Partner admins work in /admin.
  const session = await requireStaff(['case_manager', 'provider', 'org_admin', 'frontline'], '/portal');
  const { t } = await getT();
  const p = t.portal;
  const role = session.profile!.role;
  const demo = process.env.DEMO_MODE === 'true';

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-line bg-surface px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-ink">{p.title}</span>
          <span className="rounded-full bg-lavender-soft px-2.5 py-0.5 text-xs font-medium text-ink">
            {p.roleLabel[role]} · {session.profile!.full_name || session.email}
          </span>
        </div>
        <nav aria-label={p.title} className="flex flex-wrap gap-1">
          {NAV.filter((n) => (n.lawyer ? isLawyer(session.profile) : !n.roles || n.roles.includes(role))).map((n) => (
            <Link key={n.href} href={n.href} className="rounded-xl px-3 py-1.5 text-sm font-medium text-ink hover:bg-surface-muted">
              {p.nav[n.key]}
            </Link>
          ))}
        </nav>
      </div>
      {demo && <DemoSwitcher t={p.demo} current={session.email ?? ''} />}
      <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-muted">
        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
        {p.confidential}
      </p>
      <div className="mt-6">{children}</div>
    </div>
  );
}
