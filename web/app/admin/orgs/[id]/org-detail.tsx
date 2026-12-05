'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import type { Organisation, OrgStatus } from '@/lib/types';
import { setOrganisationStatus, updateOrganisation } from '../../actions';
import { OrgForm } from '../org-form';

export function OrgDetailForm({ org, t }: { org: Organisation; t: Dictionary['admin'] }) {
  const router = useRouter();
  return (
    <OrgForm
      t={t}
      initial={org}
      submitLabel={t.org.save}
      onSubmit={async (input) => {
        const res = await updateOrganisation(org.id, input);
        if (!res.ok) return t.errors[res.error];
        toast.success(t.org.saved);
        router.refresh();
        return null;
      }}
    />
  );
}

export function OrgStatusButtons({ id, status, t }: { id: string; status: OrgStatus; t: Dictionary['admin'] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (to: 'verified' | 'suspended') =>
    start(async () => {
      if (to === 'suspended' && !window.confirm(t.org.suspendHint)) return;
      const res = await setOrganisationStatus(id, to);
      if (!res.ok) toast.error(t.errors[res.error]);
      else toast.success(t.status[to]);
      router.refresh();
    });
  return (
    <>
      {status !== 'verified' && (
        <Button disabled={pending} onClick={() => run('verified')}>
          {status === 'suspended' ? t.org.reinstate : t.org.verify}
        </Button>
      )}
      {status !== 'suspended' && (
        <Button variant="outline" disabled={pending} onClick={() => run('suspended')} title={t.org.suspendHint}>
          {t.org.suspend}
        </Button>
      )}
    </>
  );
}
