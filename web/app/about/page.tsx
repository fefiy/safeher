import Link from 'next/link';
import { Eye, HandHeart, Lock, Scale, ShieldCheck, Users } from 'lucide-react';
import { getT } from '@/lib/i18n/server';

const PRINCIPLE_ICONS = [ShieldCheck, Lock, HandHeart, Users];

export default async function AboutPage() {
  const { t } = await getT();
  const a = t.about;
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{a.title}</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink-muted">{a.lead}</p>

      <section className="mt-12">
        <h2 className="text-2xl font-semibold text-ink">{a.howTitle}</h2>
        <ol className="mt-6 space-y-3">
          {a.how.map((step, i) => (
            <li key={step.title} className="flex gap-4 rounded-3xl border border-line bg-surface p-5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand">
                {i + 1}
              </span>
              <div>
                <h3 className="font-semibold text-ink">{step.title}</h3>
                <p className="mt-1 text-sm text-ink-muted">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-semibold text-ink">{a.principlesTitle}</h2>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {a.principles.map((p, i) => {
            const Icon = PRINCIPLE_ICONS[i] ?? Eye;
            return (
              <div key={p.title} className="rounded-3xl bg-lavender-soft p-5">
                <Icon className="h-6 w-6 text-lavender" aria-hidden="true" />
                <h3 className="mt-2 font-semibold text-ink">{p.title}</h3>
                <p className="mt-1 text-sm text-ink-muted">{p.body}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mt-12 grid gap-3 sm:grid-cols-2">
        <div className="rounded-3xl border border-line bg-surface p-6">
          <Scale className="h-6 w-6 text-brand" aria-hidden="true" />
          <h2 className="mt-2 font-semibold text-ink">{a.policeTitle}</h2>
          <p className="mt-1 text-sm text-ink-muted">{a.policeBody}</p>
        </div>
        <div className="rounded-3xl border border-line bg-surface p-6">
          <ShieldCheck className="h-6 w-6 text-mint" aria-hidden="true" />
          <h2 className="mt-2 font-semibold text-ink">{a.guidelineTitle}</h2>
          <p className="mt-1 text-sm text-ink-muted">{a.guidelineBody}</p>
        </div>
      </section>

      <div className="mt-12 flex flex-col gap-3 sm:flex-row">
        <Link href="/referral/new" className="inline-flex h-12 items-center justify-center rounded-2xl bg-brand px-6 font-semibold text-brand-fg hover:opacity-90">
          {a.ctaHelp}
        </Link>
        <Link href="/privacy" className="inline-flex h-12 items-center justify-center rounded-2xl border border-line bg-surface px-6 font-semibold text-ink hover:bg-surface-muted">
          {a.ctaPrivacy}
        </Link>
      </div>
    </div>
  );
}
