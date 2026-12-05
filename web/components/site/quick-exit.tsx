'use client';

import { useEffect } from 'react';
import { LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';

// A neutral page to land on. location.replace() keeps SafeHer out of the Back button.
const NEUTRAL_URL = 'https://www.google.com/search?q=weather+addis+ababa';

export function quickExit() {
  try {
    sessionStorage.clear();
  } catch {
    // ignore
  }
  // Tell open recorders and forms to drop what they hold.
  window.dispatchEvent(new Event('safeher:quick-exit'));
  document.title = 'Weather';
  window.location.replace(NEUTRAL_URL);
}

export function QuickExitButton({
  label,
  hint,
  className,
}: {
  label: string;
  hint: string;
  className?: string;
}) {
  // Pressing Esc twice within one second also exits.
  useEffect(() => {
    let last = 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const now = Date.now();
      if (now - last < 1000) quickExit();
      last = now;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <button
      type="button"
      onClick={quickExit}
      title={hint}
      aria-label={`${label}. ${hint}`}
      className={cn(
        'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-2xl bg-sos px-3.5 text-sm font-semibold text-brand-fg shadow-sm transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sos',
        className,
      )}
    >
      <LogOut className="h-4 w-4" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
