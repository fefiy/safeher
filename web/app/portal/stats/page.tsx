import { requireStaff } from '@/lib/guards';
import { getT } from '@/lib/i18n/server';
import { createAdminClient } from '@/lib/supabase/server';
import { MarkVerified } from './mark-verified';

export const metadata = { title: 'Coordination' };
export const dynamic = 'force-dynamic';

type Row = Record<string, unknown>;
const ACTIVE = ['sent', 'accepted', 'received'];

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Numbers only. No case codes, story fields or names leave this function. */
async function loadStats() {
  const db = createAdminClient();
  const now = Date.now();
  const [reports, referrals, services, healthAccepted] = await Promise.all([
    db.from('reports').select('priority').eq('consent', 'want_help'),
    db.from('referrals').select('service_id, status, due_at').neq('status', 'suggested'),
    db.from('services').select('id, name, last_verified_at, active').order('name'),
    db
      .from('case_events')
      .select('at, reports(created_at)')
      .eq('type', 'referral_status')
      .eq('data->>status', 'accepted')
      .eq('data->>need', 'health'),
  ]);

  const refs = (referrals.data ?? []) as Row[];
  const perService = new Map<string, { sent: number; completed: number; overdue: number }>();
  for (const r of refs) {
    const key = String(r.service_id ?? 'none');
    const cur = perService.get(key) ?? { sent: 0, completed: 0, overdue: 0 };
    cur.sent += 1;
    if (r.status === 'completed') cur.completed += 1;
    if (ACTIVE.includes(String(r.status)) && r.due_at && new Date(String(r.due_at)).getTime() < now) cur.overdue += 1;
    perService.set(key, cur);
  }
  const hours = ((healthAccepted.data ?? []) as Row[])
    .map((e) => {
      const created = (e.reports as Row | null)?.created_at;
      return created ? (new Date(String(e.at)).getTime() - new Date(String(created)).getTime()) / 3_600_000 : null;
    })
    .filter((x): x is number => x !== null && x >= 0);

  return {
    cases: (reports.data ?? []).length,
    critical: ((reports.data ?? []) as Row[]).filter((r) => r.priority === 'critical').length,
    sent: refs.length,
    completed: refs.filter((r) => r.status === 'completed').length,
    healthHours: median(hours),
    services: ((services.data ?? []) as Row[]).map((s) => ({
      id: String(s.id),
      name: String(s.name),
      verified: (s.last_verified_at as string | null) ?? null,
      ...(perService.get(String(s.id)) ?? { sent: 0, completed: 0, overdue: 0 }),
    })),
  };
}

export default async function StatsPage() {
  await requireStaff(['coordinator'], '/portal/stats');
  const [{ t, locale }, s] = await Promise.all([getT(), loadStats()]);
  const st = t.portal.stats;
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale === 'en' ? 'en-GB' : locale);

  const tiles = [
    { label: st.cases, value: String(s.cases) },
    { label: st.critical, value: String(s.critical) },
    { label: st.sent, value: String(s.sent) },
    { label: st.completed, value: s.sent ? `${s.completed} (${Math.round((s.completed / s.sent) * 100)}%)` : '0' },
    { label: st.healthTime, value: s.healthHours === null ? st.noData : st.hoursShort.replace('{h}', s.healthHours.toFixed(1)) },
  ];

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-ink">{st.title}</h1>
      <p className="mt-1 text-sm text-ink-muted">{st.lead}</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {tiles.map((x) => (
          <div key={x.label} className="rounded-3xl border border-line bg-surface p-4">
            <p className="text-xs text-ink-muted">{x.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">{x.value}</p>
          </div>
        ))}
      </div>

      <h2 className="mt-10 text-lg font-semibold text-ink">{st.byService}</h2>
      <div className="mt-3 overflow-x-auto rounded-3xl border border-line bg-surface">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs text-ink-muted">
            <tr>
              <th className="px-4 py-3 font-medium">{st.service}</th>
              <th className="px-4 py-3 text-right font-medium">{st.sent}</th>
              <th className="px-4 py-3 text-right font-medium">{st.completed}</th>
              <th className="px-4 py-3 text-right font-medium">{st.overdue}</th>
              <th className="px-4 py-3 font-medium">{st.verified}</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {s.services.map((x) => (
              <tr key={x.id}>
                <td className="px-4 py-3 text-ink">{x.name}</td>
                <td className="px-4 py-3 text-right tabular-nums">{x.sent}</td>
                <td className="px-4 py-3 text-right tabular-nums">{x.completed}</td>
                <td className={`px-4 py-3 text-right tabular-nums ${x.overdue ? 'font-semibold text-sos' : ''}`}>{x.overdue}</td>
                <td className="px-4 py-3 text-ink-muted">{x.verified ? date(x.verified) : st.never}</td>
                <td className="px-4 py-3 text-right">
                  <MarkVerified serviceId={x.id} label={st.markVerified} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
