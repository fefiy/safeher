import { Headset } from 'lucide-react';

/** The free helpline, shown next to "Call police 991" wherever danger is detected. */
export const HELPLINE_NUMBER = '7711';

export function HelplineCall({ label }: { label: string }) {
  return (
    <a
      href={`tel:${HELPLINE_NUMBER}`}
      className="inline-flex h-11 items-center gap-2 rounded-2xl border-2 border-sos bg-surface px-4 font-semibold text-sos"
    >
      <Headset className="h-4 w-4" aria-hidden="true" />
      {label}
    </a>
  );
}
