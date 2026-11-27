import { useEffect } from 'react';
import { AppState } from 'react-native';
import { createNavigationContainerRef } from '@react-navigation/native';
import type { AppStackParamList } from './types';
import { useAppStore } from '../store/useAppStore';

export const navigationRef = createNavigationContainerRef<AppStackParamList>();

/** SPEC M5: after 1 minute away, drop every open screen (and its draft) and show Home. */
export const AUTO_LOCK_MS = 60_000;

export function shouldAutoLock(leftAt: number | null, now: number): boolean {
  return leftAt !== null && now - leftAt >= AUTO_LOCK_MS;
}

export function useAutoLock() {
  useEffect(() => {
    let leftAt: number | null = null;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        leftAt = Date.now();
        return;
      }
      if (state !== 'active') {
        return;
      }
      const lock = shouldAutoLock(leftAt, Date.now());
      leftAt = null;
      if (lock && useAppStore.getState().session && navigationRef.isReady()) {
        navigationRef.reset({ index: 0, routes: [{ name: 'Home' }] });
      }
    });
    return () => sub.remove();
  }, []);
}
