'use client';

import { useEffect } from 'react';

/** Registers /sw.js (installable "Notes" app). Production only, so dev reloads stay fresh. */
export function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  }, []);
  return null;
}
