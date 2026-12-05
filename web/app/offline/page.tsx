import { Phone, WifiOff } from 'lucide-react';
import { getT } from '@/lib/i18n/server';

export const metadata = { title: 'Offline' };

/** Shown by the service worker when there is no connection. Helplines work without internet. */
export default async function OfflinePage() {
  const { t } = await getT();
  const o = t.org.offline;
  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <WifiOff className="h-10 w-10 text-ink-muted" aria-hidden="true" />
      <h1 className="mt-4 text-3xl font-semibold text-ink">{o.title}</h1>
      <p className="mt-2 text-ink-muted">{o.body}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <a href="tel:991" className="inline-flex h-11 items-center gap-2 rounded-2xl bg-sos px-5 font-semibold text-brand-fg">
          <Phone className="h-4 w-4" aria-hidden="true" />
          {o.police}
        </a>
        <a href="tel:7711" className="inline-flex h-11 items-center gap-2 rounded-2xl border border-line bg-surface px-5 font-semibold text-ink">
          <Phone className="h-4 w-4" aria-hidden="true" />
          {o.helpline}
        </a>
      </div>
    </div>
  );
}
