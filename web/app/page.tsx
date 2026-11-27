import Link from 'next/link';
import { ArrowRight, FileText, HeartHandshake, Lock, MapPin, Scale, ShieldAlert, Siren } from 'lucide-react';
import { ThemeToggle } from '@/components/theme-toggle';

const FEATURES = [
  {
    Icon: FileText,
    title: 'Confidential reporting',
    desc: 'Anonymous reports by text or voice in Amharic, Afaan Oromo, Tigrinya or English, with a case code to follow up.',
    tone: 'bg-brand-soft text-brand',
  },
  {
    Icon: HeartHandshake,
    title: 'AI help guide',
    desc: 'Calm guidance in her language to health, legal, counseling and protection services — always to real people.',
    tone: 'bg-lavender-soft text-lavender',
  },
  {
    Icon: MapPin,
    title: 'Checked services map',
    desc: 'One-stop centers, legal aid, counseling and police women & children units in Addis Ababa.',
    tone: 'bg-mint-soft text-mint',
  },
  {
    Icon: Siren,
    title: 'Silent SOS',
    desc: 'Hold a button or press power 3 times: silent SMS, a silent call and live location to trusted contacts.',
    tone: 'bg-sos-soft text-sos',
  },
  {
    Icon: Scale,
    title: 'Know your rights',
    desc: 'Answers from Ethiopian law with the article cited, or a question sent anonymously to a lawyer.',
    tone: 'bg-peach-soft text-peach',
  },
  {
    Icon: Lock,
    title: 'No traces',
    desc: 'Opens straight to home, quick exit on every screen, nothing left in the gallery or notifications.',
    tone: 'bg-surface-muted text-ink',
  },
];

export default function HomePage() {
  return (
    <div className="mx-auto max-w-5xl px-5 py-8 sm:py-12">
      <header className="mb-14 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex size-10 items-center justify-center rounded-2xl bg-brand text-brand-fg">
            <ShieldAlert className="size-5" aria-hidden />
          </span>
          <span className="text-lg font-bold tracking-tight text-ink">SafeHer</span>
        </div>
        <ThemeToggle />
      </header>

      <section className="mb-16 max-w-2xl">
        <p className="mb-3 text-sm font-semibold text-brand">Silent Shield · Ethiopia</p>
        <h1 className="text-4xl font-bold leading-tight tracking-tight text-ink sm:text-5xl">
          Report safely. Find help. Call for help silently.
        </h1>
        <p className="mt-5 text-lg leading-8 text-ink-muted">
          SafeHer helps women and girls report gender-based violence confidentially, reach the right service in their own
          language, and alert trusted people without making a sound.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/dashboard/login"
            className="inline-flex h-12 items-center gap-2 rounded-2xl bg-brand px-6 text-base font-semibold text-brand-fg transition hover:opacity-90"
          >
            Caseworker sign in <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </section>

      <section aria-label="What SafeHer does" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ Icon, title, desc, tone }) => (
          <div key={title} className="rounded-3xl border border-line bg-surface p-6">
            <span className={`mb-4 inline-flex size-11 items-center justify-center rounded-2xl ${tone}`}>
              <Icon className="size-5" aria-hidden />
            </span>
            <h2 className="text-base font-semibold text-ink">{title}</h2>
            <p className="mt-1.5 text-sm leading-6 text-ink-muted">{desc}</p>
          </div>
        ))}
      </section>

      <footer className="mt-16 border-t border-line pt-6 text-xs text-ink-muted">
        In immediate danger in Ethiopia, call the police on 991. SafeHer is a prototype for the BRUH-Enat 2026 hackathon.
      </footer>
    </div>
  );
}
