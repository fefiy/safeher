'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { createOrganisation } from '../actions';
import { OrgForm } from './org-form';

export function AddOrganisation({ t }: { t: Dictionary['admin'] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  if (!open) {
    return (
      <Button onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t.orgs.add}
      </Button>
    );
  }
  return (
    <div className="w-full rounded-3xl border border-line bg-surface p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-ink">{t.orgs.add}</h2>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-xl p-1.5 hover:bg-surface-muted">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <OrgForm
        t={t}
        submitLabel={t.orgs.create}
        onSubmit={async (input) => {
          const res = await createOrganisation(input);
          if (!res.ok) return t.errors[res.error];
          toast.success(t.orgs.created);
          router.push(`/admin/orgs/${res.id}`);
          return null;
        }}
      />
    </div>
  );
}
