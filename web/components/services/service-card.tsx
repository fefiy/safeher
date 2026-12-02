import Link from 'next/link';
import { Clock, MapPin, Navigation, Phone } from 'lucide-react';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { directionsUrl, telUrl } from '@/lib/service-links';
import { slugForCategory, type PublicService } from '@/lib/types';
import { cn } from '@/lib/utils';

export function ServiceCard({
  service: s,
  t,
  categories,
  distanceKm,
  selected,
  onSelect,
}: {
  service: PublicService;
  t: Dictionary['services'];
  categories: Dictionary['categories'];
  distanceKm?: number | null;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const slug = slugForCategory(s.category);
  return (
    <article
      onMouseEnter={onSelect}
      className={cn(
        'rounded-3xl border bg-surface p-5 transition-colors',
        selected ? 'border-brand' : 'border-line',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        {slug && (
          <span className="rounded-full bg-mint-soft px-2.5 py-0.5 text-xs font-medium text-mint">
            {categories[slug]}
          </span>
        )}
        {s.open24h && (
          <span className="rounded-full bg-peach-soft px-2.5 py-0.5 text-xs font-semibold text-peach">
            {t.open24h}
          </span>
        )}
        {distanceKm != null && (
          <span className="text-xs text-ink-muted">
            {distanceKm.toFixed(1)} {t.kmAway}
          </span>
        )}
      </div>
      <h3 className="mt-2 text-base font-semibold text-ink">
        <Link href={`/services/${slug ?? 'all'}/${s.slug ?? s.id}`} className="hover:text-brand hover:underline">
          {s.name}
        </Link>
      </h3>
      <dl className="mt-2 space-y-1 text-sm text-ink-muted">
        {s.address && (
          <div className="flex gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <dt className="sr-only">{t.address}</dt>
            <dd>{s.address}</dd>
          </div>
        )}
        {s.hours && (
          <div className="flex gap-2">
            <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <dt className="sr-only">{t.hours}</dt>
            <dd>{s.hours}</dd>
          </div>
        )}
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        {s.phone && (
          <a
            href={telUrl(s.phone)}
            className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-brand px-4 text-sm font-semibold text-brand-fg hover:opacity-90"
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
            {t.call}
          </a>
        )}
        <a
          href={directionsUrl(s)}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex h-10 items-center gap-1.5 rounded-2xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-muted"
        >
          <Navigation className="h-4 w-4" aria-hidden="true" />
          {t.directions}
        </a>
        <Link
          href={`/referral/new?service=${encodeURIComponent(s.id)}`}
          className="inline-flex h-10 items-center rounded-2xl bg-lavender-soft px-4 text-sm font-semibold text-ink hover:opacity-90"
        >
          {t.requestHelp}
        </Link>
      </div>
    </article>
  );
}
