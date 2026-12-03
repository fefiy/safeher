'use client';

import { demoSource } from './demo';
import { liveSource } from './live';
import type { DashboardSource } from './types';

/** Demo when DASHBOARD_DEMO=true or Supabase isn't configured; live otherwise. */
export const isDemo =
  process.env.NEXT_PUBLIC_DASHBOARD_DEMO === 'true' ||
  !process.env.NEXT_PUBLIC_SUPABASE_URL ||
  !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const source: DashboardSource = isDemo ? demoSource : liveSource;
