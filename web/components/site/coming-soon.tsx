import Link from 'next/link';
import { Hammer } from 'lucide-react';
import { getT } from '@/lib/i18n/server';

/** Temporary page for routes that later phases will build. */
export async function ComingSoon({ title, phase }: { title: string; phase: string }) {
  const { t } = await getT();
  return (
    <section className="mx-auto max-w-xl px-4 py-20 text-center">
      <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-lavender-soft text-lavender">
        <Hammer className="h-6 w-6" aria-hidden="true" />
      </span>
      <h1 className="text-2xl font-semibold text-ink">{title}</h1>
      <p className="mt-2 text-ink-muted">
        {t.comingSoon.body} <span className="font-mono text-xs">({phase})</span>
      </p>
      <Link href="/" className="mt-6 inline-block text-sm font-medium text-brand hover:underline">
        ← {t.comingSoon.back}
      </Link>
    </section>
  );
}
