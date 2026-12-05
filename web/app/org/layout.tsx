import Link from 'next/link';
import { Lock } from 'lucide-react';
import { requireStaff } from '@/lib/guards';
import { getT } from '@/lib/i18n/server';
import { isLawyer } from '@/lib/legal-questions';
import { openQuestionCount, orgName } from '@/lib/org';

export const dynamic = 'force-dynamic';

/** Organisation staff area (Team C). Only `provider` accounts; sysadmin passes every guard. */
export default async function OrgLayout({ children }: { children: React.ReactNode }) {
  const session = await requireStaff(['provider'], '/org');
  const { t } = await getT();
  const o = t.org;
  const profile = session.profile!;
  const [name, open] = await Promise.all([
    orgName(profile.org_id),
    isLawyer(profile) && profile.role === 'provider' ? openQuestionCount() : Promise.resolve(null),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-line bg-surface px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-ink">{name ?? o.title}</span>
          <span className="rounded-full bg-lavender-soft px-2.5 py-0.5 text-xs font-medium text-ink">
            {t.portal.roleLabel[profile.role]} · {profile.full_name || session.email}
          </span>
        </div>
        <nav aria-label={o.title} className="flex flex-wrap gap-1">
          <Link href="/org" className="rounded-xl px-3 py-1.5 text-sm font-medium text-ink hover:bg-surface-muted">
            {o.nav.referrals}
          </Link>
          <Link href="/org/services" className="rounded-xl px-3 py-1.5 text-sm font-medium text-ink hover:bg-surface-muted">
            {o.nav.services}
          </Link>
          {open !== null && (
            <Link href="/portal/questions" className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium text-ink hover:bg-surface-muted">
              {o.questions.link}
              {open > 0 && <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-brand-fg">{o.questions.open.replace('{n}', String(open))}</span>}
            </Link>
          )}
        </nav>
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-muted">
        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
        {o.confidential}
      </p>
      <div className="mt-6">{children}</div>
    </div>
  );
}
