'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { markServiceVerified } from '../actions';

export function MarkVerified({ serviceId, label }: { serviceId: string; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await markServiceVerified(serviceId);
          if (!res.ok) toast.error(res.error);
          router.refresh();
        })
      }
      className="h-8 rounded-xl border border-line px-3 text-xs font-semibold text-ink hover:bg-surface-muted disabled:opacity-50"
    >
      {label}
    </button>
  );
}
