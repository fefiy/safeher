'use client';

import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import { ArrowLeft, Check, Clock, FileAudio, ImageIcon, Loader2, Lock, MapPin, Siren } from 'lucide-react';
import { StatusBadge, UrgencyBadge } from '@/components/dashboard/badges';
import { ABUSE_LABEL, formatDate, STATUS_HINT, STATUS_LABEL, timeAgo } from '@/components/dashboard/labels';
import { Button } from '@/components/ui/button';
import type { CaseStatus } from '@/lib/contract';
import { source } from '@/lib/dashboard/source';
import { STATUS_ORDER, type EvidenceItem, type InboxItem } from '@/lib/dashboard/types';
import { cn } from '@/lib/utils';

export default function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [item, setItem] = useState<InboxItem | null | undefined>(undefined);
  const [evidence, setEvidence] = useState<EvidenceItem[] | null>(null);
  const [status, setStatus] = useState<CaseStatus>('received');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    source.item(id).then(
      (it) => {
        if (!alive) return;
        setItem(it);
        if (it) {
          setStatus(it.status);
          setNote(it.note ?? '');
          source.evidence(id).then(
            (ev) => alive && setEvidence(ev),
            () => alive && setEvidence([]),
          );
        }
      },
      () => alive && setItem(null),
    );
    return () => {
      alive = false;
    };
  }, [id]);

  if (item === undefined) {
    return (
      <div className="mx-auto max-w-5xl space-y-4" aria-busy="true">
        <div className="h-8 w-48 animate-pulse rounded-xl bg-surface-muted" />
        <div className="h-64 animate-pulse rounded-3xl bg-surface-muted" />
      </div>
    );
  }
  if (item === null) {
    return (
      <div className="mx-auto max-w-5xl rounded-3xl border border-dashed border-line bg-surface px-6 py-16 text-center">
        <p className="font-semibold text-ink">Case not found</p>
        <p className="mt-1 text-sm text-ink-muted">It may belong to another service.</p>
        <Link href="/dashboard/reports" className="mt-4 inline-block text-sm font-semibold text-brand">
          Back to cases
        </Link>
      </div>
    );
  }

  const dirty = status !== item.status || note !== (item.note ?? '');

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const updated = await source.updateStatus(item.referralId, status, note);
      setItem(updated);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch {
      setError('Could not save. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const photos = (evidence ?? []).filter((e) => e.kind === 'photo');
  const audio = (evidence ?? []).filter((e) => e.kind === 'audio');

  return (
    <div className="mx-auto max-w-5xl">
      <Link
        href="/dashboard/reports"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden /> All cases
      </Link>

      <header className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-2xl font-bold tracking-tight text-ink">{item.caseCode}</h1>
        <UrgencyBadge urgency={item.urgency} />
        <StatusBadge status={item.status} />
        <span className="text-sm text-ink-muted">Received {timeAgo(item.createdAt)}</span>
      </header>

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="rounded-3xl border border-line bg-surface p-6" aria-labelledby="report-h">
            <h2 id="report-h" className="sr-only">Report</h2>
            <dl className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              <Fact label="What happened">
                {item.fromSos ? (
                  <span className="inline-flex items-center gap-1.5 text-sos">
                    <Siren className="size-4" aria-hidden /> SOS alert
                  </span>
                ) : item.abuseType ? (
                  ABUSE_LABEL[item.abuseType]
                ) : (
                  '—'
                )}
              </Fact>
              <Fact label="When">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="size-4 text-ink-muted" aria-hidden /> {formatDate(item.occurredAt)}
                </span>
              </Fact>
              <Fact label="Where">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-4 text-ink-muted" aria-hidden /> {item.locationLabel ?? 'Not given'}
                </span>
              </Fact>
            </dl>

            <div className="mt-6 border-t border-line pt-5">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">Her words</p>
              {item.description ? (
                <p className="whitespace-pre-wrap text-[15px] leading-7 text-ink">{item.description}</p>
              ) : (
                <p className="text-sm text-ink-muted">
                  {item.fromSos
                    ? 'This draft was created from an SOS recording. Listen to the audio below.'
                    : 'No description.'}
                </p>
              )}
            </div>

            <p className="mt-5 rounded-2xl bg-surface-muted px-4 py-3 text-xs text-ink-muted">
              {item.consent === 'want_help'
                ? 'She asked for help. Contact her only through safe means and never leave messages that name SafeHer.'
                : 'She chose “only record it”. Do not contact her unless she asks for help.'}
            </p>
          </section>

          <section className="rounded-3xl border border-line bg-surface p-6" aria-labelledby="evidence-h">
            <h2 id="evidence-h" className="mb-4 text-sm font-semibold text-ink">Evidence</h2>
            {evidence === null ? (
              <div className="h-20 animate-pulse rounded-2xl bg-surface-muted" />
            ) : evidence.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-ink-muted">
                <ImageIcon className="size-4" aria-hidden /> No photos or audio with this report.
              </p>
            ) : (
              <div className="space-y-5">
                {photos.length ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {photos.map((p) => (
                      <a
                        key={p.url}
                        href={p.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="block overflow-hidden rounded-2xl border border-line"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.url} alt={p.label} className="aspect-square w-full object-cover" />
                      </a>
                    ))}
                  </div>
                ) : null}
                {audio.length ? (
                  <ul className="space-y-2">
                    {audio.map((a) => (
                      <li key={a.url} className="flex flex-col gap-2 rounded-2xl bg-surface-muted p-3 sm:flex-row sm:items-center">
                        <span className="flex w-36 shrink-0 items-center gap-2 text-xs font-medium text-ink">
                          <FileAudio className="size-4 text-ink-muted" aria-hidden /> {a.label}
                        </span>
                        <audio controls preload="none" src={a.url} className="h-9 w-full" />
                      </li>
                    ))}
                  </ul>
                ) : null}
                <p className="flex items-center gap-1.5 text-xs text-ink-muted">
                  <Lock className="size-3.5" aria-hidden /> Links expire after 5 minutes. Do not download or forward.
                </p>
              </div>
            )}
          </section>
        </div>

        <aside className="xl:sticky xl:top-8 xl:self-start">
          <section className="rounded-3xl border border-line bg-surface p-5" aria-labelledby="status-h">
            <h2 id="status-h" className="text-sm font-semibold text-ink">Case status</h2>
            <p className="mt-1 text-xs text-ink-muted">She sees this when she checks her case code.</p>
            <ol className="mt-4 space-y-2">
              {STATUS_ORDER.map((s, i) => {
                const selected = s === status;
                const done = STATUS_ORDER.indexOf(status) > i;
                return (
                  <li key={s}>
                    <button
                      type="button"
                      onClick={() => setStatus(s)}
                      aria-pressed={selected}
                      className={cn(
                        'flex w-full items-start gap-3 rounded-2xl border px-3 py-2.5 text-left transition-colors',
                        selected ? 'border-brand bg-brand-soft' : 'border-line hover:bg-surface-muted',
                      )}
                    >
                      <span
                        className={cn(
                          'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                          selected || done ? 'bg-brand text-brand-fg' : 'bg-surface-muted text-ink-muted',
                        )}
                      >
                        {done ? <Check className="size-3" aria-hidden /> : i + 1}
                      </span>
                      <span>
                        <span className="block text-sm font-semibold text-ink">{STATUS_LABEL[s]}</span>
                        <span className="block text-xs text-ink-muted">{STATUS_HINT[s]}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>

            <label className="mt-5 block">
              <span className="mb-1.5 block text-xs font-semibold text-ink-muted">Note (shown to her with the status)</span>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={4}
                maxLength={2000}
                placeholder="e.g. We called you. Please come to the center any morning."
                className="w-full rounded-2xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/25"
              />
            </label>
            {error ? (
              <p role="alert" className="mt-2 text-sm text-sos">
                {error}
              </p>
            ) : null}
            <Button
              className={cn('mt-3 w-full', saved && 'pointer-events-none bg-mint text-white')}
              size="lg"
              onClick={save}
              disabled={(!dirty && !saved) || saving}
            >
              {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : saved ? <Check className="size-4" aria-hidden /> : null}
              {saved ? 'Saved' : 'Save changes'}
            </Button>
            <p className="mt-2 text-center text-[11px] text-ink-muted">Last updated {timeAgo(item.updatedAt)}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{label}</dt>
      <dd className="mt-1 text-sm font-medium text-ink">{children}</dd>
    </div>
  );
}
