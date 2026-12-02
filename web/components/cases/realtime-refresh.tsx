'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

/** Refresh the page when the case's plan or timeline changes (Realtime, RLS-filtered). */
export function RealtimeRefresh({ reportId }: { reportId: string }) {
  const router = useRouter();
  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 300);
    };
    const channel = supabase
      .channel(`case-${reportId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'referrals', filter: `report_id=eq.${reportId}` }, refresh)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'case_events', filter: `report_id=eq.${reportId}` }, refresh)
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [reportId, router]);
  return null;
}

