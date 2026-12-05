import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Clock, Languages, MapPin, Navigation, Phone, ShieldCheck } from 'lucide-react';
import { ServiceMap } from '@/components/services/service-map';
import { LANGUAGES } from '@/lib/i18n/dictionaries';
import { getT } from '@/lib/i18n/server';
import { directionsUrl, telUrl } from '@/lib/service-links';
import { getService } from '@/lib/services';
import { slugForCategory } from '@/lib/types';

export default async function ServiceDetailPage({ params }: { params: Promise<{ type: string; id: string }> }) {
  const { id } = await params;
  const [{ t, locale }, s] = await Promise.all([getT(), getService(decodeURIComponent(id))]);
  if (!s) notFound();
  const slug = slugForCategory(s.category);
  const st = t.services;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <Link href={slug ? `/services/${slug}` : '/services'} className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {slug ? t.categories[slug] : st.back}
      </Link>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {slug && <span className="rounded-full bg-mint-soft px-2.5 py-0.5 text-xs font-medium text-mint">{t.categories[slug]}</span>}
        {s.open24h && <span className="rounded-full bg-peach-soft px-2.5 py-0.5 text-xs font-semibold text-peach">{st.open24h}</span>}
      </div>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink">{s.name}</h1>
      {s.description && <p className="mt-2 text-ink-muted">{s.description}</p>}

      <div className="mt-6 flex flex-wrap gap-2">
        {s.phone && (
          <a href={telUrl(s.phone)} className="inline-flex h-12 items-center gap-2 rounded-2xl bg-brand px-5 font-semibold text-brand-fg hover:opacity-90">
            <Phone className="h-5 w-5" aria-hidden="true" />
            {st.call}
          </a>
        )}
        <a
          href={directionsUrl(s)}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex h-12 items-center gap-2 rounded-2xl border border-line bg-surface px-5 font-semibold text-ink hover:bg-surface-muted"
        >
          <Navigation className="h-5 w-5" aria-hidden="true" />
          {st.directions}
        </a>
        <Link
          href={`/referral/new?service=${encodeURIComponent(s.id)}`}
          className="inline-flex h-12 items-center rounded-2xl bg-lavender-soft px-5 font-semibold text-ink hover:opacity-90"
        >
          {st.requestHelp}
        </Link>
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <dl className="space-y-4 rounded-3xl border border-line bg-surface p-6 text-sm">
          {s.address && (
            <div className="flex gap-3">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />
              <div><dt className="font-medium text-ink">{st.address}</dt><dd className="text-ink-muted">{s.address}</dd></div>
            </div>
          )}
          {s.hours && (
            <div className="flex gap-3">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />
              <div><dt className="font-medium text-ink">{st.hours}</dt><dd className="text-ink-muted">{s.hours}</dd></div>
            </div>
          )}
          {s.phone && (
            <div className="flex gap-3">
              <Phone className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />
              <div><dt className="font-medium text-ink">{st.phone}</dt><dd className="text-ink-muted">{s.phone}</dd></div>
            </div>
          )}
          {s.languages.length > 0 && (
            <div className="flex gap-3">
              <Languages className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />
              <div>
                <dt className="font-medium text-ink">{st.languages}</dt>
                <dd className="text-ink-muted">{s.languages.map((l) => LANGUAGES.find((x) => x.code === l)?.label ?? l).join(', ')}</dd>
              </div>
            </div>
          )}
          <div className="flex gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />
            <div>
              <dt className="font-medium text-ink">{st.lastVerified}</dt>
              <dd className="text-ink-muted">
                {s.lastVerifiedAt ? new Date(s.lastVerifiedAt).toLocaleDateString(locale === 'en' ? 'en-GB' : locale) : st.notVerified}
              </dd>
            </div>
          </div>
        </dl>
        {s.lat != null && s.lng != null && (
          <ServiceMap services={[s]} selectedId={s.id} zoom={14} className="h-72 w-full overflow-hidden rounded-3xl border border-line md:h-full md:min-h-72" />
        )}
      </div>

      <p className="mt-8 text-sm font-medium text-sos">{st.emergency}</p>
    </div>
  );
}
