'use client';

import { useEffect, useState } from 'react';

/** Live time left until the 72h health deadline. */
export function Countdown({ deadline, template, label }: { deadline: string; template: string; label: string }) {
  const end = new Date(deadline).getTime();
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);

  const left = Math.max(0, end - (now ?? end));
  const h = Math.floor(left / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  return (
    <div className="rounded-2xl bg-surface px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-0.5 text-3xl font-semibold tabular-nums text-sos" aria-live="off">
        {now === null ? '—' : template.replace('{h}', String(h)).replace('{m}', String(m).padStart(2, '0'))}
      </p>
    </div>
  );
}
