'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';

type ThemePref = 'system' | 'light' | 'dark';

const THEME_EVENT = 'safeher-theme-change';

function applyThemePref(pref: ThemePref) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', pref === 'system' ? 'light dark' : pref);
  }
}

function subscribe(onStoreChange: () => void) {
  window.addEventListener('storage', onStoreChange);
  window.addEventListener(THEME_EVENT, onStoreChange);
  return () => {
    window.removeEventListener('storage', onStoreChange);
    window.removeEventListener(THEME_EVENT, onStoreChange);
  };
}

function getSnapshot(): ThemePref {
  try {
    const stored = localStorage.getItem('color-scheme');
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }
  } catch {
    // Ignore storage restrictions
  }
  return 'system';
}

function getServerSnapshot(): ThemePref {
  return 'system';
}

const DEFAULT_LABELS = { label: 'Colour theme', light: 'Light', dark: 'Dark', auto: 'Auto' };

export function ThemeToggle({ t = DEFAULT_LABELS }: { t?: { label: string; light: string; dark: string; auto: string } }) {
  const pref = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    applyThemePref(pref);
  }, [pref]);

  const selectTheme = (next: ThemePref) => {
    applyThemePref(next);
    try {
      if (next === 'system') {
        localStorage.removeItem('color-scheme');
      } else {
        localStorage.setItem('color-scheme', next);
      }
    } catch {
      // Ignore storage restrictions
    }
    window.dispatchEvent(new Event(THEME_EVENT));
  };

  const options: Array<{ id: ThemePref; label: string; Icon: typeof Sun }> = [
    { id: 'light', label: t.light, Icon: Sun },
    { id: 'dark', label: t.dark, Icon: Moon },
    { id: 'system', label: t.auto, Icon: Monitor },
  ];

  return (
    <div
      role="group"
      aria-label={t.label}
      className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-muted p-1"
    >
      {options.map(({ id, label, Icon }) => {
        const active = pref === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => selectTheme(id)}
            aria-pressed={active}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
              active ? 'bg-brand text-brand-fg shadow-xs' : 'text-ink-muted hover:text-ink',
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
