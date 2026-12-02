'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { FormError, Input, Label } from '@/components/ui/field';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { linkCase } from './actions';

export function LinkCaseForm({ t }: { t: Dictionary['myCases']['link'] }) {
  const router = useRouter();
  const [caseCode, setCaseCode] = useState('');
  const [linkCode, setLinkCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <section className="mt-12 rounded-3xl bg-lavender-soft p-6">
      <h2 className="text-lg font-semibold text-ink">{t.title}</h2>
      <p className="mt-1 text-sm text-ink-muted">{t.lead}</p>
      <form
        className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          if (!caseCode.trim() || !linkCode.trim()) return setError(t.invalid);
          start(async () => {
            const res = await linkCase(caseCode, linkCode);
            if (res.ok && res.code) router.push(`/my-cases/${encodeURIComponent(res.code)}`);
            else setError(res.ok ? null : res.error === 'invalid' ? t.invalid : t.notFound);
          });
        }}
      >
        <div>
          <Label htmlFor="case-code">{t.caseCode}</Label>
          <Input id="case-code" value={caseCode} onChange={(e) => setCaseCode(e.target.value)} placeholder="SS-0000-AB" autoComplete="off" className="mt-1.5 font-mono uppercase" />
        </div>
        <div>
          <Label htmlFor="link-code">{t.linkCode}</Label>
          <Input id="link-code" value={linkCode} onChange={(e) => setLinkCode(e.target.value)} placeholder="XXXX-XXXX" autoComplete="off" className="mt-1.5 font-mono uppercase" />
        </div>
        <button type="submit" disabled={pending} className="h-12 rounded-2xl bg-brand px-5 font-semibold text-brand-fg hover:opacity-90 disabled:opacity-60">
          {t.submit}
        </button>
      </form>
      {error && <div className="mt-4"><FormError>{error}</FormError></div>}
    </section>
  );
}
