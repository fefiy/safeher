import Link from 'next/link';
import { HeartHandshake } from 'lucide-react';
import { getT } from '@/lib/i18n/server';

export default async function Under18Page() {
  const { t } = await getT();
  const u = t.under18;
  return (
    <section className="mx-auto max-w-xl px-4 py-12">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-lavender-soft text-lavender">
        <HeartHandshake className="h-6 w-6" aria-hidden="true" />
      </span>
      <h1 className="mt-4 text-2xl font-semibold text-ink">{u.title}</h1>
      <p className="mt-2 text-ink-muted">{u.lead}</p>
      <ul className="mt-6 space-y-3">
        {u.points.map((p) => (
          <li key={p} className="rounded-2xl border border-line bg-surface p-4 text-sm text-ink">
            {p}
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Link
          href="/services/one-stop"
          className="inline-flex h-12 items-center justify-center rounded-2xl bg-brand px-5 font-semibold text-brand-fg hover:opacity-90"
        >
          {u.findOneStop}
        </Link>
        <Link
          href="/assist"
          className="inline-flex h-12 items-center justify-center rounded-2xl bg-lavender-soft px-5 font-semibold text-ink hover:opacity-90"
        >
          {u.talk}
        </Link>
      </div>
    </section>
  );
}
