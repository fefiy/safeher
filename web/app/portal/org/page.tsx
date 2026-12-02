import { requireStaff } from '@/lib/guards';
import { getT } from '@/lib/i18n/server';
import { createAdminClient } from '@/lib/supabase/server';
import { ServiceEditor } from './service-editor';

export const metadata = { title: 'My organisation' };
export const dynamic = 'force-dynamic';

type Row = Record<string, unknown>;

export default async function OrgPage() {
  const session = await requireStaff(['org_admin'], '/portal/org');
  const { t } = await getT();
  const o = t.portal.org;
  const orgId = session.profile?.org_id ?? null;
  const isSys = session.profile?.role === 'sysadmin';
  if (!orgId && !isSys) return <p className="text-ink-muted">{o.noOrg}</p>;

  const db = createAdminClient();
  let staffQ = db.from('profiles').select('id, full_name, role, service_type').neq('role', 'survivor').order('full_name');
  let svcQ = db.from('services').select('*').order('name');
  if (!isSys) {
    staffQ = staffQ.eq('org_id', orgId!);
    svcQ = svcQ.eq('org_id', orgId!);
  }
  const [{ data: staff }, { data: services }, org] = await Promise.all([
    staffQ,
    svcQ,
    orgId ? db.from('organizations').select('name').eq('id', orgId).maybeSingle<{ name: string }>() : Promise.resolve({ data: null }),
  ]);

  return (
    <div className="space-y-10">
      <h1 className="text-2xl font-semibold tracking-tight text-ink">{org.data?.name ?? o.title}</h1>

      <section>
        <h2 className="text-lg font-semibold text-ink">{o.staff}</h2>
        <ul className="mt-3 divide-y divide-line rounded-3xl border border-line bg-surface">
          {((staff ?? []) as Row[]).map((s) => (
            <li key={String(s.id)} className="flex justify-between gap-3 px-5 py-3 text-sm">
              <span className="text-ink">{String(s.full_name || '—')}</span>
              <span className="text-ink-muted">
                {(t.portal.roleLabel as Record<string, string>)[String(s.role)] ?? String(s.role)}
                {s.service_type ? ` · ${String(s.service_type)}` : ''}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-ink">{o.services}</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {((services ?? []) as Row[]).map((s) => (
            <ServiceEditor
              key={String(s.id)}
              id={String(s.id)}
              name={String(s.name)}
              initial={{ hours: String(s.hours ?? ''), phone: String(s.phone ?? ''), open24h: s.open_24h === true }}
              t={o}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
