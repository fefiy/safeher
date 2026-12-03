'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { List, LocateFixed, Map as MapIcon, Search } from 'lucide-react';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { SERVICE_CATEGORY_SLUGS, type PublicService, type ServiceCategorySlug } from '@/lib/types';
import { cn } from '@/lib/utils';
import { ServiceCard } from './service-card';
import { ServiceMap } from './service-map';

const SLUGS = Object.keys(SERVICE_CATEGORY_SLUGS) as ServiceCategorySlug[];
// The directory has a few hundred places; the list shows them a page at a time (the map shows all).
const PAGE = 30;

function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

export function ServiceDirectory({
  services,
  active,
  t,
  categories,
}: {
  services: PublicService[];
  active: ServiceCategorySlug | null;
  t: Dictionary['services'];
  categories: Dictionary['categories'];
}) {
  const [query, setQuery] = useState('');
  const [only24h, setOnly24h] = useState(false);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [locStatus, setLocStatus] = useState<'idle' | 'locating' | 'denied'>('idle');
  const [selected, setSelected] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<'list' | 'map'>('list');
  const [shown, setShown] = useState(PAGE);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = services
      .filter((s) => !only24h || s.open24h)
      .filter((s) => !q || `${s.name} ${s.address ?? ''}`.toLowerCase().includes(q))
      .map((s) => ({
        s,
        d: me && s.lat != null && s.lng != null ? distanceKm(me, { lat: s.lat, lng: s.lng }) : null,
      }));
    if (me) list.sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9));
    return list;
  }, [services, query, only24h, me]);

  function locate() {
    if (!('geolocation' in navigator)) return setLocStatus('denied');
    setLocStatus('locating');
    // Used only in this browser tab to sort the list; never sent or stored.
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setShown(PAGE);
        setLocStatus('idle');
      },
      () => setLocStatus('denied'),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }

  const tabClass = (on: boolean) =>
    cn(
      'shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors',
      on ? 'bg-brand text-brand-fg' : 'border border-line bg-surface text-ink-muted hover:text-ink',
    );

  return (
    <div>
      {/* Category tabs */}
      <nav aria-label="Categories" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
        <Link href="/services" className={tabClass(active === null)} aria-current={active === null ? 'page' : undefined}>
          {t.all}
        </Link>
        {SLUGS.map((slug) => (
          <Link
            key={slug}
            href={`/services/${slug}`}
            className={tabClass(active === slug)}
            aria-current={active === slug ? 'page' : undefined}
          >
            {categories[slug]}
          </Link>
        ))}
      </nav>

      {/* Filters */}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">{t.search}</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(PAGE);
            }}
            placeholder={t.search}
            className="h-11 w-full rounded-2xl border border-line bg-surface pl-10 pr-4 text-sm text-ink placeholder:text-ink-muted/70 focus-visible:outline-2 focus-visible:outline-brand/30"
          />
        </label>
        <label className="inline-flex h-11 items-center gap-2 rounded-2xl border border-line bg-surface px-4 text-sm text-ink">
          <input type="checkbox" checked={only24h} onChange={(e) => {
              setOnly24h(e.target.checked);
              setShown(PAGE);
            }} className="h-4 w-4 accent-brand" />
          {t.only24h}
        </label>
        <button
          type="button"
          onClick={locate}
          title={t.nearMeHint}
          className={cn(
            'inline-flex h-11 items-center justify-center gap-2 rounded-2xl border px-4 text-sm font-medium',
            me ? 'border-lavender bg-lavender-soft text-ink' : 'border-line bg-surface text-ink hover:bg-surface-muted',
          )}
        >
          <LocateFixed className="h-4 w-4" aria-hidden="true" />
          {locStatus === 'locating' ? t.locating : t.nearMe}
        </button>
      </div>
      {locStatus === 'denied' && <p className="mt-2 text-xs text-ink-muted">{t.locationDenied}</p>}
      {me && <p className="mt-2 text-xs text-ink-muted">{t.nearMeHint}</p>}

      {/* Mobile list/map switch */}
      <div className="mt-4 flex gap-2 lg:hidden">
        {(['list', 'map'] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setMobileView(v)}
            aria-pressed={mobileView === v}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium',
              mobileView === v ? 'bg-ink text-canvas' : 'border border-line text-ink-muted',
            )}
          >
            {v === 'list' ? <List className="h-4 w-4" aria-hidden="true" /> : <MapIcon className="h-4 w-4" aria-hidden="true" />}
            {v === 'list' ? t.showList : t.showMap}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className={cn('space-y-3', mobileView === 'map' && 'hidden lg:block')}>
          <p className="text-sm text-ink-muted">
            {visible.length} {t.count}
          </p>
          {visible.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-line p-8 text-center text-sm text-ink-muted">{t.empty}</p>
          ) : (
            visible.slice(0, shown).map(({ s, d }) => (
              <ServiceCard
                key={s.id}
                service={s}
                t={t}
                categories={categories}
                distanceKm={d}
                selected={selected === s.id}
                onSelect={() => setSelected(s.id)}
              />
            ))
          )}
          {visible.length > shown && (
            <button
              type="button"
              onClick={() => setShown((n) => n + PAGE)}
              className="h-11 w-full rounded-2xl border border-line bg-surface text-sm font-medium text-ink hover:bg-surface-muted"
            >
              {t.showMore} ({visible.length - shown})
            </button>
          )}
        </div>
        <div className={cn(mobileView === 'list' && 'hidden lg:block')}>
          <div className="sticky top-20">
            <ServiceMap
              services={visible.map((v) => v.s)}
              selectedId={selected}
              onSelect={(id) => {
                setSelected(id);
                // A marker past the current page: show the list down to its card.
                const i = visible.findIndex((v) => v.s.id === id);
                if (i >= shown) setShown(Math.ceil((i + 1) / PAGE) * PAGE);
              }}
              me={me}
              className="h-[60vh] min-h-80 w-full overflow-hidden rounded-3xl border border-line lg:h-[calc(100vh-7rem)]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
