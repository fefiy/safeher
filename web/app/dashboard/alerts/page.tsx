'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CircleCheck, FileAudio, MapPinOff, Radio } from 'lucide-react';
import { LiveDot } from '@/components/dashboard/badges';
import { duration, timeAgo, TRIGGER_LABEL } from '@/components/dashboard/labels';
import { source } from '@/lib/dashboard/source';
import type { AlertSummary, EvidenceItem } from '@/lib/dashboard/types';
import { cn } from '@/lib/utils';

// MapLibre needs the browser; load it only on the client.
const LiveMap = dynamic(() => import('@/components/maps/LiveMap').then((m) => m.LiveMap), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-surface-muted" />,
});

export default function AlertsPage() {
  const [alerts, setAlerts] = useState<AlertSummary[] | null>(null);
  const [error, setError] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  // Audio is kept per alert, so switching alerts never shows the wrong recordings.
  const [audioFor, setAudioFor] = useState<{ id: string; items: EvidenceItem[] } | null>(null);
  const audio = focus && audioFor?.id === focus ? audioFor.items : null;
  const [, tick] = useState(0);

  const load = useCallback(async () => {
    try {
      setAlerts(await source.alerts());
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    source.alerts().then(
      (v) => alive && setAlerts(v),
      () => alive && setError(true),
    );
    const stop = source.watchAlerts(load);
    const clock = setInterval(() => tick((n) => n + 1), 20_000);
    return () => {
      alive = false;
      stop();
      clearInterval(clock);
    };
  }, [load]);

  useEffect(() => {
    if (!focus) return;
    let alive = true;
    source.alertAudio(focus).then(
      (items) => alive && setAudioFor({ id: focus, items }),
      () => alive && setAudioFor({ id: focus, items: [] }),
    );
    return () => {
      alive = false;
    };
  }, [focus]);

  const active = useMemo(() => (alerts ?? []).filter((a) => a.status === 'active'), [alerts]);
  const ended = useMemo(() => (alerts ?? []).filter((a) => a.status !== 'active'), [alerts]);
  const trails = useMemo(
    () => (alerts ?? []).map((a) => ({ id: a.id, points: a.trail, active: a.status === 'active' })),
    [alerts],
  );

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-ink">
            Live alerts {active.length ? <LiveDot /> : null}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {active.length
              ? `${active.length} active now. Locations update about every 30 seconds.`
              : 'No active SOS alerts. This page updates by itself.'}
          </p>
        </div>
      </div>

      {error ? (
        <div role="alert" className="mb-4 flex items-center justify-between rounded-2xl bg-sos-soft px-4 py-3 text-sm text-sos">
          Could not load alerts.
          <button type="button" onClick={load} className="font-semibold hover:underline">
            Try again
          </button>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="h-[55vh] overflow-hidden rounded-3xl border border-line bg-surface lg:h-[72vh]">
          <LiveMap trails={trails} focusId={focus} onSelect={setFocus} className="size-full" />
        </div>

        <div className="space-y-6">
          <AlertList
            title="Active"
            empty="No one needs help right now."
            alerts={active}
            focus={focus}
            onFocus={setFocus}
            loading={alerts === null}
          />
          {ended.length ? (
            <AlertList title="Ended in the last 12 hours" alerts={ended} focus={focus} onFocus={setFocus} />
          ) : null}

          {focus ? (
            <section className="rounded-3xl border border-line bg-surface p-4" aria-labelledby="audio-h">
              <h2 id="audio-h" className="mb-3 text-sm font-semibold text-ink">Audio from this alert</h2>
              {audio === null ? (
                <div className="h-12 animate-pulse rounded-2xl bg-surface-muted" />
              ) : audio.length === 0 ? (
                <p className="text-sm text-ink-muted">No audio received yet. Parts arrive every 15 seconds.</p>
              ) : (
                <ul className="space-y-2">
                  {audio.map((a) => (
                    <li key={a.url} className="rounded-2xl bg-surface-muted p-2.5">
                      <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-ink">
                        <FileAudio className="size-3.5 text-ink-muted" aria-hidden /> {a.label}
                      </span>
                      <audio controls preload="none" src={a.url} className="h-9 w-full" />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function AlertList({
  title,
  empty,
  alerts,
  focus,
  onFocus,
  loading = false,
}: {
  title: string;
  empty?: string;
  alerts: AlertSummary[];
  focus: string | null;
  onFocus: (id: string | null) => void;
  loading?: boolean;
}) {
  return (
    <section aria-label={title}>
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">{title}</h2>
      {loading ? (
        <div className="h-20 animate-pulse rounded-3xl bg-surface-muted" />
      ) : alerts.length === 0 ? (
        <p className="flex items-center gap-2 rounded-3xl border border-dashed border-line bg-surface px-4 py-6 text-sm text-ink-muted">
          <Radio className="size-4" aria-hidden /> {empty}
        </p>
      ) : (
        <ul className="space-y-2">
          {alerts.map((a) => {
            const last = a.trail[a.trail.length - 1];
            const isActive = a.status === 'active';
            const selected = focus === a.id;
            return (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => onFocus(selected ? null : a.id)}
                  aria-pressed={selected}
                  className={cn(
                    'w-full rounded-3xl border p-4 text-left transition-colors',
                    selected ? 'border-sos bg-sos-soft' : 'border-line bg-surface hover:bg-surface-muted',
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                      {isActive ? <LiveDot /> : <CircleCheck className="size-4 text-mint" aria-hidden />}
                      {isActive ? 'Active' : 'She is safe'}
                    </span>
                    <span className="text-xs text-ink-muted">{duration(a.startedAt, a.endedAt)}</span>
                  </div>
                  <p className="mt-1.5 text-xs text-ink-muted">
                    {TRIGGER_LABEL[a.trigger]} · started {timeAgo(a.startedAt)}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-muted">
                    {last ? (
                      <>Last location {timeAgo(last.at)}</>
                    ) : (
                      <>
                        <MapPinOff className="size-3.5" aria-hidden /> No location yet
                      </>
                    )}
                  </p>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
