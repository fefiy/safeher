'use client';

import { useRouter } from 'next/navigation';
import { MfaForm } from '@/components/auth/mfa-form';

export function MfaStep({ next }: { next: string }) {
  const router = useRouter();
  return (
    <MfaForm
      onDone={() => {
        router.replace(next);
        router.refresh();
      }}
    />
  );
}
