'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import type { OrgService } from '@/lib/org';
import type { ServiceType } from '@/lib/types';
import { cn } from '@/lib/utils';
import { editService, proposeService } from '../actions';

type S = Dictionary['org']['services'];
const input = 'mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-ink';

export function ServiceForm({
  t,
  categories,
  service,
}: {
  t: S;
  categories: Array<{ value: ServiceType; label: string }>;
  service: OrgService | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [v, setV] = useState({
    name: service?.name ?? '',
    category: (service?.category ?? categories[0]?.value ?? 'health') as ServiceType,
    description: service?.description ?? '',
    address: service?.address ?? '',
    phone: service?.phone ?? '',
    hours: service?.hours ?? '',
    open24h: service?.open24h ?? false,
    lat: '',
    lng: '',
  });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setV((old) => ({ ...old, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }));
  const id = (k: string) => `${service?.id ?? 'new'}-${k}`;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = (x: string) => (x.trim() === '' ? null : Number(x));
    const data = { ...v, lat: num(v.lat), lng: num(v.lng) };
    if ((data.lat === null) !== (data.lng === null) || Number.isNaN(data.lat) || Number.isNaN(data.lng)) {
      toast.error(t.form.invalid);
      return;
    }
    start(async () => {
      const res = service ? await editService(service.id, data) : await proposeService(data);
      if (!res.ok) {
        toast.error(res.error === 'invalid' ? t.form.invalid : t.form.failed);
        return;
      }
      toast.success(t.form.sent);
      if (!service) setV((old) => ({ ...old, name: '', description: '', address: '', phone: '', hours: '', open24h: false, lat: '', lng: '' }));
      router.refresh();
    });
  };

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm font-medium text-ink" htmlFor={id('name')}>
        {t.form.name}
        <input id={id('name')} required minLength={3} maxLength={120} value={v.name} onChange={set('name')} className={input} />
      </label>
      <label className="block text-sm font-medium text-ink" htmlFor={id('category')}>
        {t.form.category}
        <select id={id('category')} value={v.category} onChange={set('category')} className={cn(input, 'h-[42px]')}>
          {categories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium text-ink sm:col-span-2" htmlFor={id('description')}>
        {t.form.description}
        <textarea id={id('description')} maxLength={600} rows={2} value={v.description} onChange={set('description')} className={input} />
      </label>
      <label className="block text-sm font-medium text-ink" htmlFor={id('address')}>
        {t.form.address}
        <input id={id('address')} required minLength={3} maxLength={200} value={v.address} onChange={set('address')} className={input} />
      </label>
      <label className="block text-sm font-medium text-ink" htmlFor={id('phone')}>
        {t.form.phone}
        <input id={id('phone')} type="tel" maxLength={40} pattern="[+0-9\s()\-]*" value={v.phone} onChange={set('phone')} className={input} />
      </label>
      <label className="block text-sm font-medium text-ink" htmlFor={id('hours')}>
        {t.form.hours}
        <input id={id('hours')} maxLength={120} placeholder={t.form.hoursPlaceholder} value={v.hours} onChange={set('hours')} disabled={v.open24h} className={input} />
      </label>
      <label className="flex items-center gap-2 self-end pb-2 text-sm font-medium text-ink">
        <input type="checkbox" checked={v.open24h} onChange={set('open24h')} className="h-4 w-4" />
        {t.form.open24h}
      </label>
      <fieldset className="sm:col-span-2">
        <legend className="text-sm font-medium text-ink">{t.form.location}</legend>
        <p className="text-xs text-ink-muted">{t.form.locationHint}</p>
        <div className="mt-1 grid grid-cols-2 gap-3">
          <input aria-label={t.form.lat} inputMode="decimal" placeholder="9.0108" value={v.lat} onChange={set('lat')} className={input} />
          <input aria-label={t.form.lng} inputMode="decimal" placeholder="38.7613" value={v.lng} onChange={set('lng')} className={input} />
        </div>
      </fieldset>
      <div className="sm:col-span-2">
        <button type="submit" disabled={pending} className="inline-flex h-10 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-fg disabled:opacity-50">
          {service ? t.form.save : t.form.submit}
        </button>
      </div>
    </form>
  );
}
