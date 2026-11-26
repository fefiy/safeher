import { CheckCircle2, HeartHandshake, MapPin, ShieldAlert, FileText, Scale } from 'lucide-react';
import { ThemeToggle } from '@/components/theme-toggle';
import { Card } from '@/components/ui/card';
import { MOCK_REPORTS, MOCK_SERVICES } from '@/lib/contract';

export default function HomePage() {
  const cards = [
    {
      title: 'Confidential Reporting',
      desc: 'Anonymous submission with case codes and encrypted evidence.',
      badge: `${MOCK_REPORTS.length} mock cases`,
      tone: 'bg-brand-soft text-ink',
      Icon: FileText,
    },
    {
      title: 'AI Help Guide',
      desc: 'Multilingual calm support in English, Amharic, Afaan Oromo & Tigrinya.',
      badge: 'M2 ready',
      tone: 'bg-lavender-soft text-ink',
      Icon: HeartHandshake,
    },
    {
      title: 'Services Map & Referral',
      desc: 'Verified health, legal, psychosocial & protection centers in Addis.',
      badge: `${MOCK_SERVICES.length} mock places`,
      tone: 'bg-mint-soft text-ink',
      Icon: MapPin,
    },
    {
      title: 'Know Your Rights (RAG)',
      desc: 'Ethiopian Criminal & Family Code guidance + anonymous lawyer Q&A.',
      badge: 'M7 ready',
      tone: 'bg-peach-soft text-ink',
      Icon: Scale,
    },
  ];

  return (
    <main className="mx-auto max-w-4xl px-5 py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-soft text-brand">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink">SafeHer</h1>
            <p className="text-sm text-ink-muted">
              Phase 0 Setup &middot; Caseworker Portal &amp; API Contract
            </p>
          </div>
        </div>
        <ThemeToggle />
      </header>

      <Card className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-mint-soft text-mint">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-medium text-ink">API Server &amp; Contract Ready</p>
            <p className="text-xs text-ink-muted">
              Mobile app connectivity endpoint: <code className="font-mono">GET /api/health</code>
            </p>
          </div>
        </div>
        <a
          href="/api/health"
          className="inline-flex items-center rounded-2xl border border-line bg-surface-muted px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-brand-soft"
        >
          Test /api/health
        </a>
      </Card>

      <section className="grid gap-4 sm:grid-cols-2">
        {cards.map(({ title, desc, badge, tone, Icon }) => (
          <Card key={title} className="flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className={`inline-flex h-10 w-10 items-center justify-center rounded-2xl ${tone}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>
                {badge}
              </span>
            </div>
            <div>
              <h2 className="text-base font-semibold text-ink">{title}</h2>
              <p className="mt-1 text-sm text-ink-muted">{desc}</p>
            </div>
          </Card>
        ))}
      </section>
    </main>
  );
}
