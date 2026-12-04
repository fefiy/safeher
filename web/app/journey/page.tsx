import Link from 'next/link';
import { ArrowRight, HandHeart, Megaphone, Scale, ShieldCheck, Smartphone, Sprout, Sunrise } from 'lucide-react';
import { getT } from '@/lib/i18n/server';

const ICONS = [Sunrise, ShieldCheck, HandHeart, Scale, Sprout, Megaphone];
const TINTS = ['bg-lavender-soft', 'bg-sos-soft', 'bg-mint-soft', 'bg-brand-soft', 'bg-peach-soft', 'bg-lavender-soft'];

/** The survivor's journey: six stages, non-linear, each linked to what SafeHer offers. */
export default async function JourneyPage() {
  const { t } = await getT();
  const j = t.journey;
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{j.title}</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink-muted">{j.lead}</p>
      <p className="mt-4 inline-flex rounded-full bg-surface-muted px-3 py-1 text-sm text-ink">{j.nonLinear}</p>

      <div className="mt-10 grid gap-4 md:grid-cols-2">
        {j.phases.map((phase, i) => {
          const Icon = ICONS[i] ?? Sunrise;
          return (
            <section key={phase.key} id={phase.key} className="flex flex-col rounded-3xl border border-line bg-surface p-6">
              <div className="flex items-center gap-3">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${TINTS[i]}`}>
                  <Icon className="h-5 w-5 text-ink" aria-hidden="true" />
                </span>
                <h2 className="font-semibold text-ink">{phase.title}</h2>
              </div>
              <p className="mt-3 text-sm text-ink-muted">{phase.body}</p>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink">
                {phase.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              <div className="mt-auto flex flex-wrap gap-2 pt-4">
                {phase.links.map((l) => (
                  <Link
                    key={l.href + l.label}
                    href={l.href}
                    className="inline-flex min-h-11 items-center gap-1 rounded-2xl border border-line px-3 text-sm font-medium text-ink hover:bg-surface-muted"
                  >
                    {l.label}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <section className="mt-10 flex flex-col gap-3 rounded-3xl bg-mint-soft p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
          <div>
            <h2 className="font-semibold text-ink">{j.basicPhoneTitle}</h2>
            <p className="text-sm text-ink-muted">{j.basicPhoneBody}</p>
          </div>
        </div>
        <Link href="/ussd" className="inline-flex min-h-11 items-center rounded-2xl bg-brand px-4 font-semibold text-brand-fg">
          {j.basicPhoneLink}
        </Link>
      </section>
    </div>
  );
}
