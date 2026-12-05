'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { FormError, Label } from '@/components/ui/field';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { reviewService } from '../actions';

export function ReviewButtons({ serviceId, t }: { serviceId: string; t: Dictionary['admin'] }) {
  const router = useRouter();
  const r = t.review;
  const [pending, start] = useTransition();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const decide = (decision: 'approved' | 'rejected') =>
    start(async () => {
      if (decision === 'rejected' && note.trim().length < 3) {
        setError(r.noteRequired);
        return;
      }
      const res = await reviewService(serviceId, decision, note);
      if (!res.ok) {
        toast.error(t.errors[res.error]);
        return;
      }
      toast.success(decision === 'approved' ? r.approved : r.rejected);
      router.refresh();
    });

  return (
    <div className="mt-5 space-y-3 border-t border-line pt-4">
      {rejecting && (
        <div>
          <FormError>{error}</FormError>
          <Label htmlFor={`note-${serviceId}`} className="mt-2">{r.note}</Label>
          <textarea
            id={`note-${serviceId}`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            rows={2}
            className="mt-1.5 block w-full rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-ink"
          />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={() => decide('approved')}>{r.approve}</Button>
        <Button
          variant="outline"
          disabled={pending}
          onClick={() => (rejecting ? decide('rejected') : setRejecting(true))}
        >
          {r.reject}
        </Button>
      </div>
    </div>
  );
}
