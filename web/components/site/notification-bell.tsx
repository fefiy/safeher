'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, BellRing } from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import type { AppNotification } from '@/lib/types';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { cn } from '@/lib/utils';

type Strings = Dictionary['notifications'];

function messageFor(n: AppNotification, isStaff: boolean, t: Strings): string {
  // Survivors only ever see neutral text: someone else may be looking at the screen.
  if (!isStaff) {
    if (n.type === 'legal_question_answered') return t.survivorAnswer;
    return n.type === 'access_requested' ? t.survivorAccess : t.survivorUpdate;
  }
  if (n.type === 'case_created' && n.urgent) return t.case_created_urgent;
  return t[n.type];
}

function linkFor(n: AppNotification, isStaff: boolean): string {
  // Ask a lawyer: case_code holds the question code (Q-…), there is no case.
  if (n.type === 'legal_question_asked' || n.type === 'legal_question_answered') {
    return isStaff ? '/portal/questions' : n.case_code ? `/rights/questions/${n.case_code}` : '/rights';
  }
  if (n.type === 'service_reviewed') return '/org/services';
  if (!n.case_code) return isStaff ? '/portal' : '/my-cases';
  return isStaff ? `/portal/cases/${n.case_code}` : `/my-cases/${n.case_code}`;
}

export function NotificationBell({
  userId,
  isStaff,
  t,
}: {
  userId: string;
  isStaff: boolean;
  t: Strings;
}) {
  const router = useRouter();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  // Initial unread list + live updates through Supabase Realtime (RLS limits rows to this user).
  useEffect(() => {
    const supabase = createClient();
    let active = true;

    supabase
      .from('notifications')
      .select('*')
      .is('read_at', null)
      .order('created_at', { ascending: false })
      .limit(20)
      .then(({ data }) => {
        if (active && data) setItems(data as AppNotification[]);
      });

    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_id=eq.${userId}`,
        },
        (payload) => {
          const n = payload.new as AppNotification;
          setItems((prev) => [n, ...prev].slice(0, 20));
          const text = messageFor(n, isStaff, t);
          if (isStaff && n.urgent) {
            toast.error(text, {
              description: n.case_code ?? undefined,
              duration: 15000,
              action: { label: n.case_code ?? '→', onClick: () => router.push(linkFor(n, true)) },
            });
            if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
              new Notification(`SafeHer — ${text}`, { body: n.case_code ?? '' });
            }
          } else {
            toast(text);
          }
        },
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [userId, isStaff, t, router]);

  // Close the panel on outside click.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  const markRead = useCallback(async (ids: string[]) => {
    if (ids.length === 0) return;
    setItems((prev) => prev.filter((n) => !ids.includes(n.id)));
    await createClient()
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .in('id', ids);
  }, []);

  const unread = items.length;
  const hasUrgent = isStaff && items.some((n) => n.urgent);

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`${t.title}${unread ? ` (${unread})` : ''}`}
        aria-expanded={open}
        className={cn(
          'relative inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-line bg-surface text-ink transition-colors hover:bg-surface-muted',
          hasUrgent && 'border-sos text-sos',
        )}
      >
        {unread ? <BellRing className="h-4.5 w-4.5" aria-hidden="true" /> : <Bell className="h-4.5 w-4.5" aria-hidden="true" />}
        {unread > 0 && (
          <span
            className={cn(
              'absolute -right-1 -top-1 min-w-5 rounded-full px-1 text-center text-[11px] font-semibold leading-5 text-brand-fg',
              hasUrgent ? 'bg-sos' : 'bg-brand',
            )}
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-line bg-surface shadow-lg">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold text-ink">{t.title}</p>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => markRead(items.map((n) => n.id))}
                className="text-xs font-medium text-brand hover:underline"
              >
                {t.markAll}
              </button>
            )}
          </div>
          {unread === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-ink-muted">{t.empty}</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => {
                      markRead([n.id]);
                      setOpen(false);
                      router.push(linkFor(n, isStaff));
                    }}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-muted"
                  >
                    <span
                      className={cn(
                        'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                        isStaff && n.urgent ? 'bg-sos' : 'bg-brand',
                      )}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-ink">
                        {isStaff && n.urgent && (
                          <span className="mr-1.5 rounded-full bg-sos-soft px-1.5 py-0.5 text-[11px] font-semibold text-sos">
                            {t.urgent}
                          </span>
                        )}
                        {messageFor(n, isStaff, t)}
                      </span>
                      <span className="mt-0.5 block text-xs text-ink-muted">
                        {n.case_code ? `${n.case_code} · ` : ''}
                        {new Date(n.created_at).toLocaleString()}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {isStaff && typeof Notification !== 'undefined' && Notification.permission === 'default' && (
            <button
              type="button"
              onClick={() => Notification.requestPermission()}
              className="w-full border-t border-line px-4 py-2.5 text-xs font-medium text-brand hover:bg-surface-muted"
            >
              {t.enableAlerts}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
