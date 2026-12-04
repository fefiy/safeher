'use client';

import { useRouter } from 'next/navigation';
import { MfaForm } from '@/components/auth/mfa-form';
import { createClient } from '@/lib/supabase/client';

export function MfaStep({ next }: { next: string }) {
  const router = useRouter();
  return (
    <MfaForm
      client={createClient()}
      onDone={() => {
        router.replace(next);
        router.refresh();
      }}
    />
  );
}
