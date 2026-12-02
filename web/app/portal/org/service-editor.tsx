'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Input, Label } from '@/components/ui/field';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { updateService } from '../actions';

export function ServiceEditor({
  id,
  name,
  initial,
  t,
}: {
  id: string;
  name: string;
  initial: { hours: string; phone: string; open24h: boolean };
  t: Dictionary['portal']['org'];
}) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <form
      className="rounded-3xl border border-line bg-surface p-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await updateService(id, v);
          if (res.ok) toast.success(t.saved);
          else toast.error(res.error);
          router.refresh();
        });
      }}
    >
      <h3 className="font-semibold text-ink">{name}</h3>
      <div className="mt-3 space-y-3">
        <div>
          <Label htmlFor={`h-${id}`}>{t.hours}</Label>
          <Input id={`h-${id}`} value={v.hours} onChange={(e) => setV({ ...v, hours: e.target.value })} className="mt-1" />
        </div>
        <div>
          <Label htmlFor={`p-${id}`}>{t.phone}</Label>
          <Input id={`p-${id}`} value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} className="mt-1" inputMode="tel" />
        </div>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={v.open24h} onChange={(e) => setV({ ...v, open24h: e.target.checked })} className="h-5 w-5 accent-[var(--primary)]" />
          {t.open24h}
        </label>
      </div>
      <button type="submit" disabled={pending} className="mt-4 h-10 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-fg disabled:opacity-60">
        {t.save}
      </button>
    </form>
  );
}
