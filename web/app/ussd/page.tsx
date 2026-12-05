import { Smartphone } from 'lucide-react';
import { UssdPhone } from './ussd-phone';

export const metadata = { title: 'SafeHer — Basic phone' };

/** M12: USSD menu for basic phones, simulated in the browser for the demo. */
export default function UssdPage() {
  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 md:grid-cols-[1fr_320px] md:items-start">
      <div>
        <p className="inline-flex items-center gap-1.5 rounded-full bg-lavender-soft px-2.5 py-0.5 text-xs font-medium text-ink">
          <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
          Simulator
        </p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Help from any phone</h1>
        <p className="mt-2 max-w-xl text-ink-muted">
          Many women have a basic phone, or a phone someone else checks. A USSD menu needs no app, no internet and leaves
          nothing installed. This page simulates it; a real launch would connect the same menu to a telecom USSD gateway.
        </p>
        <ul className="mt-5 space-y-2 text-sm text-ink">
          <li><strong>1 Get help</strong> — choose what happened and when. A case is created for a case worker, and urgent health care is triaged at once.</li>
          <li><strong>2 Check my case</strong> — case code plus a secret code. Shows progress only, never the story.</li>
          <li><strong>3 Nearest service</strong> — 24-hour places first, with phone numbers.</li>
          <li><strong>4 Health care within 72h</strong> — what to do after sexual violence.</li>
        </ul>
        <p className="mt-5 text-sm text-ink-muted">
          Only menu numbers are sent: no name, phone number or story. Dial <code className="font-mono">*6060#</code> (demo
          code) to start.
        </p>
      </div>
      <UssdPhone />
    </div>
  );
}
