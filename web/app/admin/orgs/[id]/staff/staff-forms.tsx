'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { FormError, Input, Label, Select } from '@/components/ui/field';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import type { ServiceType } from '@/lib/types';
import { addStaff, removeStaff } from '../../../actions';

const SERVICE_TYPES: ServiceType[] = ['one_stop', 'health', 'psychosocial', 'legal', 'police', 'protection', 'shelter', 'association', 'livelihood'];

export function AddStaff({ orgId, defaultType, t }: { orgId: string; defaultType: ServiceType; t: Dictionary['admin'] }) {
  const router = useRouter();
  const s = t.staff;
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Shown once, kept only in this component's memory.
  const [created, setCreated] = useState<{ name: string; email: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);

  if (created) {
    return (
      <div role="status" className="space-y-3 rounded-2xl bg-mint-soft p-4">
        <p className="font-semibold text-ink">{s.passwordTitle}</p>
        <p className="text-sm text-ink">{s.passwordLead.replace('{name}', created.name)}</p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="rounded-xl bg-surface px-3 py-2 text-sm text-ink">{created.email}</code>
          <code className="rounded-xl bg-surface px-3 py-2 font-mono text-sm text-ink">{created.password}</code>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              await navigator.clipboard.writeText(created.password).catch(() => undefined);
              setCopied(true);
            }}
          >
            {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
            {copied ? s.copied : s.copy}
          </Button>
        </div>
        <Button
          size="sm"
          onClick={() => {
            setCreated(null);
            setCopied(false);
          }}
        >
          {s.done}
        </Button>
      </div>
    );
  }

  return (
    <form
      className="grid gap-4 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        const input = {
          fullName: String(f.get('fullName') ?? ''),
          email: String(f.get('email') ?? ''),
          serviceType: String(f.get('serviceType') ?? '') as ServiceType,
        };
        setPending(true);
        setError(null);
        const res = await addStaff(orgId, input);
        setPending(false);
        if (!res.ok) {
          setError(t.errors[res.error]);
          return;
        }
        form.reset();
        setCreated({ name: input.fullName, email: input.email.trim().toLowerCase(), password: res.password });
        router.refresh();
      }}
    >
      <div className="sm:col-span-4">
        <FormError>{error}</FormError>
      </div>
      <div>
        <Label htmlFor="staff-name">{s.fullName}</Label>
        <Input id="staff-name" name="fullName" required minLength={2} maxLength={120} autoComplete="off" className="mt-1.5" />
      </div>
      <div>
        <Label htmlFor="staff-email">{s.email}</Label>
        <Input id="staff-email" name="email" type="email" required maxLength={160} autoComplete="off" className="mt-1.5" />
      </div>
      <div>
        <Label htmlFor="staff-type">{s.serviceType}</Label>
        <Select id="staff-type" name="serviceType" defaultValue={defaultType} className="mt-1.5">
          {SERVICE_TYPES.map((x) => (
            <option key={x} value={x}>{x}</option>
          ))}
        </Select>
      </div>
      <Button type="submit" size="lg" disabled={pending}>{s.create}</Button>
    </form>
  );
}

export function RemoveStaff({ orgId, userId, t }: { orgId: string; userId: string; t: Dictionary['admin'] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          if (!window.confirm(t.staff.removeConfirm)) return;
          const res = await removeStaff(orgId, userId);
          if (!res.ok) toast.error(t.errors[res.error]);
          else toast.success(t.staff.removed);
          router.refresh();
        })
      }
      className="h-8 rounded-xl border border-line px-3 text-xs font-semibold text-sos hover:bg-sos-soft disabled:opacity-50"
    >
      {t.staff.remove}
    </button>
  );
}
