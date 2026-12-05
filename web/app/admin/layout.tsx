import Link from 'next/link';
import { Lock } from 'lucide-react';
import { requireStaff } from '@/lib/guards';
import { getT } from '@/lib/i18n/server';
import { ROLE_LABEL } from '@/lib/roles';

export const metadata = { title: 'Admin', robots: { index: false, follow: false } };

/** SafeHer admin: partner admins (coordinator) and the general admin (sysadmin). */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireStaff(['coordinator'], '/admin');
  const { t } = await getT();
  const a = t.admin;
  const role = session.profile!.role;
  const nav = [
    { href: '/admin', label: a.nav.overview },
    { href: '/admin/orgs', label: a.nav.orgs },
    { href: '/admin/services', label: a.nav.services },
    ...(role === 'sysadmin' ? [{ href: '/admin/stats', label: a.nav.stats }] : []),
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-line bg-surface px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-ink">{a.title}</span>
          <span className="rounded-full bg-lavender-soft px-2.5 py-0.5 text-xs font-medium text-ink">
            {ROLE_LABEL[role]} · {session.profile!.full_name || session.email}
          </span>
        </div>
        <nav aria-label={a.title} className="flex flex-wrap gap-1">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="rounded-xl px-3 py-1.5 text-sm font-medium text-ink hover:bg-surface-muted">
              {n.label}
            </Link>
          ))}
        </nav>
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-muted">
        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
        {t.portal.confidential}
      </p>
      <div className="mt-6">{children}</div>
    </div>
  );
}
