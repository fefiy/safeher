'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormError, Input, Label } from '@/components/ui/field';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { NEEDS, type Need, type Organisation } from '@/lib/types';
import type { OrgInput } from '../actions';

/** Organisation fields, shared by "Add organisation" and the detail page. */
export function OrgForm({
  t,
  initial,
  submitLabel,
  onSubmit,
}: {
  t: Dictionary['admin'];
  initial?: Organisation;
  submitLabel: string;
  onSubmit: (input: OrgInput) => Promise<string | null>;
}) {
  const [needs, setNeeds] = useState<Need[]>(initial?.needs ?? []);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const o = t.orgs;

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setPending(true);
        setError(null);
        const err = await onSubmit({
          name: String(f.get('name') ?? ''),
          type: String(f.get('type') ?? ''),
          region: String(f.get('region') ?? ''),
          phone: String(f.get('phone') ?? ''),
          email: String(f.get('email') ?? ''),
          needs,
        });
        setPending(false);
        setError(err);
      }}
    >
      <FormError>{error}</FormError>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="org-name">{o.name}</Label>
          <Input id="org-name" name="name" required minLength={2} maxLength={160} defaultValue={initial?.name} className="mt-1.5" />
        </div>
        <div>
          <Label htmlFor="org-type">{o.type}</Label>
          <Input id="org-type" name="type" maxLength={60} defaultValue={initial?.type ?? ''} placeholder="health, legal, ngo…" className="mt-1.5" />
        </div>
        <div>
          <Label htmlFor="org-region">{o.region}</Label>
          <Input id="org-region" name="region" required maxLength={80} defaultValue={initial?.region || 'Addis Ababa'} className="mt-1.5" />
        </div>
        <div>
          <Label htmlFor="org-phone">{o.phone}</Label>
          <Input id="org-phone" name="phone" type="tel" maxLength={40} defaultValue={initial?.phone ?? ''} className="mt-1.5" />
        </div>
        <div>
          <Label htmlFor="org-email">{o.email}</Label>
          <Input id="org-email" name="email" type="email" maxLength={160} defaultValue={initial?.email ?? ''} className="mt-1.5" />
        </div>
      </div>
      <fieldset>
        <legend className="text-sm font-medium text-ink">{o.needs}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {NEEDS.map((n) => {
            const on = needs.includes(n);
            return (
              <label
                key={n}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-2xl border px-3 py-2 text-sm ${on ? 'border-brand bg-brand-soft text-ink' : 'border-line text-ink-muted'}`}
              >
                <input
                  type="checkbox"
                  className="accent-[var(--color-brand)]"
                  checked={on}
                  onChange={() => setNeeds((cur) => (on ? cur.filter((x) => x !== n) : [...cur, n]))}
                />
                {t.needs[n]}
              </label>
            );
          })}
        </div>
      </fieldset>
      <Button type="submit" disabled={pending}>{submitLabel}</Button>
    </form>
  );
}
