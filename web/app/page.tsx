import Link from 'next/link';
import {
  Building2,
  Clock,
  HandHeart,
  HeartPulse,
  Home as HomeIcon,
  Lock,
  MessageCircleHeart,
  Mic,
  Scale,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { getT } from '@/lib/i18n/server';
import { SERVICE_CATEGORY_SLUGS, type ServiceCategorySlug } from '@/lib/types';

const CATEGORY_ICONS: Record<ServiceCategorySlug, typeof HeartPulse> = {
  'one-stop': Building2,
  health: HeartPulse,
  police: ShieldCheck,
  counselling: HandHeart,
  legal: Scale,
  shelter: HomeIcon,
  associations: Users,
};

export default async function HomePage() {
  const { t } = await getT();
  const h = t.home;
  const slugs = Object.keys(SERVICE_CATEGORY_SLUGS) as ServiceCategorySlug[];

  return (
    <div className="mx-auto max-w-6xl px-4">
      {/* Hero */}
      <section className="py-12 sm:py-16">
        <p className="text-sm font-medium text-brand">{h.eyebrow}</p>
        <h1 className="mt-3 max-w-2xl text-3xl font-semibold tracking-tight text-ink sm:text-5xl">
          {h.title}
        </h1>
        <p className="mt-4 max-w-2xl text-base text-ink-muted sm:text-lg">{h.lead}</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/referral/new"
            className="inline-flex h-12 items-center justify-center rounded-2xl bg-brand px-6 text-base font-semibold text-brand-fg shadow-sm hover:opacity-90"
          >
            {h.ctaReferral}
          </Link>
          <Link
            href="/assist"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-lavender-soft px-6 text-base font-semibold text-ink hover:opacity-90"
          >
            <MessageCircleHeart className="h-5 w-5 text-lavender" aria-hidden="true" />
            {h.ctaAssist}
          </Link>
          <Link
            href="/services"
            className="inline-flex h-12 items-center justify-center rounded-2xl border border-line bg-surface px-6 text-base font-semibold text-ink hover:bg-surface-muted"
          >
            {h.ctaServices}
          </Link>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-sm text-ink-muted">
          <Mic className="h-4 w-4" aria-hidden="true" />
          {h.voiceNote}
        </p>
      </section>

      {/* 72-hour health message */}
      <section className="rounded-3xl border border-peach/30 bg-peach-soft p-6 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-4">
            <Clock className="mt-1 h-6 w-6 shrink-0 text-peach" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-semibold text-ink">{h.urgentTitle}</h2>
              <p className="mt-1 max-w-2xl text-sm text-ink-muted">{h.urgentBody}</p>
            </div>
          </div>
          <Link
            href="/services/one-stop"
            className="inline-flex h-11 shrink-0 items-center justify-center rounded-2xl bg-peach px-5 text-sm font-semibold text-brand-fg hover:opacity-90"
          >
            {h.urgentCta}
          </Link>
        </div>
      </section>

      {/* How it works */}
      <section className="py-14">
        <h2 className="text-2xl font-semibold text-ink">{h.howTitle}</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {h.steps.map((step, i) => (
            <li key={step.title} className="rounded-3xl border border-line bg-surface p-5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand">
                {i + 1}
              </span>
              <h3 className="mt-3 font-semibold text-ink">{step.title}</h3>
              <p className="mt-1 text-sm text-ink-muted">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Service categories */}
      <section>
        <h2 className="text-2xl font-semibold text-ink">{h.servicesTitle}</h2>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {slugs.map((slug) => {
            const Icon = CATEGORY_ICONS[slug];
            return (
              <Link
                key={slug}
                href={`/services/${slug}`}
                className="group flex gap-3 rounded-3xl border border-line bg-surface p-5 transition-colors hover:border-brand hover:bg-brand-soft/40"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-mint-soft text-mint">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-semibold text-ink group-hover:text-brand">
                    {t.categories[slug]}
                  </span>
                  <span className="mt-0.5 block text-sm text-ink-muted">{t.categoryHints[slug]}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Privacy */}
      <section className="mt-14 rounded-3xl bg-lavender-soft p-6 sm:p-8">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
          <Lock className="h-5 w-5 text-lavender" aria-hidden="true" />
          {h.privacyTitle}
        </h2>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {h.privacyPoints.map((p) => (
            <li key={p} className="flex gap-2 text-sm text-ink">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-lavender" aria-hidden="true" />
              {p}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
