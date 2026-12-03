'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CircleCheck, Ear, Navigation, PhoneOff, ShieldAlert, WifiOff } from 'lucide-react';
import { timeAgo } from '@/components/dashboard/labels';

const LiveMap = dynamic(() => import('@/components/maps/LiveMap').then((m) => m.LiveMap), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-surface-muted" />,
});

type Track =
  | { state: 'loading' }
  | { state: 'missing' }
  | { state: 'safe' }
  | { state: 'active'; startedAt: string; points: Array<{ lat: number; lng: number; at: string }> };

const POLL_MS = 10_000;

/**
 * What a trusted contact sees: where she is now and her trail, nothing else
 * (no name, phone or report). Polls every 10 s; once she is safe it shows only that.
 */
export function TrackingView({ token }: { token: string }) {
  const [track, setTrack] = useState<Track>({ state: 'loading' });
  const [offline, setOffline] = useState(false);
  const [, tick] = useState(0);
  const stopped = useRef(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/track/${encodeURIComponent(token)}`, { cache: 'no-store' });
      if (res.status === 404) {
        stopped.current = true;
        setTrack({ state: 'missing' });
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as { status: 'active' | 'safe'; startedAt?: string; points?: [] };
      setOffline(false);
      if (body.status === 'safe') {
        stopped.current = true;
        setTrack({ state: 'safe' });
      } else {
        setTrack({ state: 'active', startedAt: body.startedAt ?? new Date().toISOString(), points: body.points ?? [] });
      }
    } catch {
      setOffline(true);
    }
  }, [token]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const id = setInterval(() => {
      if (!stopped.current) load();
      tick((n) => n + 1);
    }, POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [load]);

  if (track.state === 'loading') {
    return (
      <main className="grid min-h-screen place-items-center" aria-busy="true">
        <div className="size-8 animate-spin rounded-full border-2 border-line border-t-brand" aria-label="Loading" />
      </main>
    );
  }

  if (track.state === 'safe' || track.state === 'missing') {
    const safe = track.state === 'safe';
    return (
      <main className="grid min-h-screen place-items-center px-4">
        <div className="max-w-sm text-center">
          <span
            className={`mx-auto mb-5 flex size-16 items-center justify-center rounded-full ${
              safe ? 'bg-mint-soft text-mint' : 'bg-surface-muted text-ink-muted'
            }`}
          >
            {safe ? <CircleCheck className="size-8" aria-hidden /> : <ShieldAlert className="size-8" aria-hidden />}
          </span>
          <h1 className="text-2xl font-bold text-ink">{safe ? 'She is safe' : 'This link is not active'}</h1>
          <p className="mt-2 text-sm leading-6 text-ink-muted">
            {safe
              ? 'She has said she is safe. Location sharing has stopped and this link no longer shows anything.'
              : 'The alert has ended or the link is wrong.'}
          </p>
        </div>
      </main>
    );
  }

  const last = track.points[track.points.length - 1];

  return (
    <main className="flex min-h-screen flex-col">
      <header className="border-b border-line bg-surface px-4 py-3">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="relative flex size-3">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-sos opacity-60" />
              <span className="relative inline-flex size-3 rounded-full bg-sos" />
            </span>
            <div>
              <h1 className="text-base font-bold leading-tight text-ink">SOS — live location</h1>
              <p className="text-xs text-ink-muted">
                Started {timeAgo(track.startedAt)}
                {last ? ` · updated ${timeAgo(last.at)}` : ''}
              </p>
            </div>
          </div>
          {last ? (
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${last.lat},${last.lng}`}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl bg-brand px-3.5 py-2 text-sm font-semibold text-brand-fg"
            >
              <Navigation className="size-4" aria-hidden /> Directions
            </a>
          ) : null}
        </div>
      </header>

      {offline ? (
        <p role="status" className="flex items-center justify-center gap-2 bg-peach-soft px-4 py-2 text-xs text-peach">
          <WifiOff className="size-3.5" aria-hidden /> Connection lost — showing the last known location.
        </p>
      ) : null}

      <div className="relative min-h-[50vh] flex-1">
        {track.points.length ? (
          <div className="absolute inset-0">
            <LiveMap
              trails={[{ id: 'her', points: track.points, active: true }]}
              focusId="her"
              className="size-full"
              label="Her live location"
            />
          </div>
        ) : (
          <div className="absolute inset-0 grid place-items-center bg-surface-muted px-6 text-center text-sm text-ink-muted">
            Waiting for her first location. This page updates by itself.
          </div>
        )}
      </div>

      <section className="border-t border-line bg-surface px-4 py-4" aria-label="What to do">
        <ul className="mx-auto grid max-w-3xl gap-3 text-sm text-ink sm:grid-cols-3">
          <li className="flex items-start gap-2.5">
            <Ear className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
            If you get a silent call from her, stay quiet and listen.
          </li>
          <li className="flex items-start gap-2.5">
            <PhoneOff className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
            Do not call her back or send messages — it could put her in danger.
          </li>
          <li className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-sos" aria-hidden />
            If you believe she is in danger, call the police on 991 and give them this location.
          </li>
        </ul>
      </section>
    </main>
  );
}
