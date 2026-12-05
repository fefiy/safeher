import { getT } from '@/lib/i18n/server';
import { listProposedServices } from '../data';
import { ReviewButtons } from './review-buttons';

export const dynamic = 'force-dynamic';

export default async function ServiceReviewPage() {
  const [{ t, locale }, items] = await Promise.all([getT(), listProposedServices()]);
  const r = t.admin.review;
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale === 'en' ? 'en-GB' : locale);

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-ink">{r.title}</h1>
      <p className="mt-1 text-sm text-ink-muted">{r.lead}</p>
      {items.length === 0 && (
        <p className="mt-6 rounded-3xl border border-line bg-surface p-8 text-center text-ink-muted">{r.none}</p>
      )}
      <div className="mt-6 space-y-4">
        {items.map((s) => {
          const rows: Array<[string, string | null]> = [
            [r.category, s.category],
            [r.address, s.address],
            [r.phone, s.phone],
            [r.hours, s.open24h ? r.open24h : s.hours],
            [r.languages, s.languages.join(', ') || null],
            [r.description, s.description],
          ];
          return (
            <article key={s.id} className="rounded-3xl border border-line bg-surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-ink">{s.name}</h2>
                  <p className="text-sm text-ink-muted">
                    {s.orgName ?? '—'}
                    {s.proposerName && <> · {r.proposedBy.replace('{name}', s.proposerName)}</>}
                    {s.createdAt && <> · {date(s.createdAt)}</>}
                  </p>
                </div>
              </div>
              <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                {rows.map(([label, value]) => (
                  <div key={label} className={label === r.description ? 'sm:col-span-2' : undefined}>
                    <dt className="text-xs text-ink-muted">{label}</dt>
                    <dd className="whitespace-pre-line text-ink">{value || '—'}</dd>
                  </div>
                ))}
              </dl>
              <ReviewButtons serviceId={s.id} t={t.admin} />
            </article>
          );
        })}
      </div>
    </div>
  );
}
