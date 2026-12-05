import { requireUser } from '@/lib/guards';
import { getT } from '@/lib/i18n/server';
import { createClient } from '@/lib/supabase/server';
import { isStaffRole } from '@/lib/types';
import { usernameFromEmail } from '@/lib/username';
import { AccountForm, DeleteAccount } from './account-forms';

export default async function AccountPage() {
  const session = await requireUser('/account');
  const { t } = await getT();
  const supabase = await createClient();
  const { data } = await supabase
    .from('profiles')
    .select('full_name, language, safe_contact')
    .eq('id', session.userId)
    .maybeSingle<{ full_name: string; language: string; safe_contact: string }>();

  const username = usernameFromEmail(session.email);

  return (
    <section className="mx-auto w-full max-w-xl space-y-6 px-4 py-12">
      <h1 className="text-2xl font-semibold tracking-tight text-ink">{t.account.title}</h1>
      <div className="rounded-3xl border border-line bg-surface p-6">
        <p className="mb-4 text-sm text-ink-muted">
          {username ? `${t.auth.username}: ${username}` : session.email}
        </p>
        <AccountForm
          userId={session.userId}
          initial={{
            full_name: data?.full_name ?? '',
            language: data?.language ?? 'en',
            safe_contact: data?.safe_contact ?? 'in_app_only',
          }}
          canEmail={!username}
          t={t}
        />
      </div>
      {!isStaffRole(session.profile?.role) && <DeleteAccount t={t.account} />}
    </section>
  );
}
