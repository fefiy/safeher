'use client';

import { useState, useTransition } from 'react';
import { ABUSE_TYPES, WHEN_OPTIONS } from '@/lib/referral';
import { ussdCheckCase, ussdGetHelp, ussdServices } from './actions';

const SHORT_CODE = '*6060#';

type Screen =
  | { id: 'idle' }
  | { id: 'main' }
  | { id: 'danger' }
  | { id: 'dangerInfo' }
  | { id: 'type'; inDanger: boolean }
  | { id: 'when'; inDanger: boolean; abuseType: (typeof ABUSE_TYPES)[number] }
  | { id: 'confirm'; inDanger: boolean; abuseType: (typeof ABUSE_TYPES)[number]; when: (typeof WHEN_OPTIONS)[number] }
  | { id: 'caseCode' }
  | { id: 'caseSecret'; code: string }
  | { id: 'services' }
  | { id: 'text'; body: string };

const MAIN = 'SafeHer\n1 Get help\n2 Check my case\n3 Nearest service\n4 Health care within 72h\n0 Exit';
const SERVICE_KINDS = ['health', 'police', 'legal', 'shelter'] as const;
const STATUS: Record<string, string> = {
  suggested: 'suggested',
  sent: 'sent, waiting',
  accepted: 'accepted',
  contacted: 'they contacted you',
  completed: 'done',
  declined: 'declined',
  paused: 'paused',
  not_reached: 'could not reach you',
};
const INFO_72H =
  'After sexual violence, free medicine can prevent HIV and pregnancy. It works best within 72 hours, and care still helps later. You do not need to go to police first. Go to a One-Stop Centre or health centre.\n0 Menu';

function screenText(s: Screen): string {
  switch (s.id) {
    case 'idle':
      return `Dial ${SHORT_CODE} and press Send`;
    case 'main':
      return MAIN;
    case 'danger':
      return 'Are you in danger now?\n1 Yes\n2 No\n0 Menu';
    case 'dangerInfo':
      return 'Call police 991 or the helpline 7711 now if you can.\n1 Continue to ask for help\n0 Menu';
    case 'type':
      return 'What happened?\n1 Physical\n2 Sexual\n3 Emotional\n4 Money/economic\n5 Online\n0 Menu';
    case 'when':
      return 'When did it happen?\n1 Today\n2 Yesterday\n3 2-3 days ago\n4 Longer ago\n5 I don’t remember\n0 Menu';
    case 'confirm':
      return 'Send a request for help? A case worker will follow up. No story or name is sent.\n1 Yes, send\n2 No\n0 Menu';
    case 'caseCode':
      return 'Enter your case code (e.g. SS-4821-KQ)\n0 Menu';
    case 'caseSecret':
      return 'Enter your secret code (8 letters/numbers)\n0 Menu';
    case 'services':
      return 'Which service?\n1 Health / One-Stop Centre\n2 Police\n3 Legal aid\n4 Shelter\n0 Menu';
    case 'text':
      return s.body;
  }
}

/** A basic-phone USSD session, simulated. Nothing is stored in the browser. */
export function UssdPhone() {
  const [screen, setScreen] = useState<Screen>({ id: 'idle' });
  const [input, setInput] = useState('');
  const [pending, startTransition] = useTransition();

  function send() {
    const v = input.trim();
    setInput('');
    if (screen.id === 'idle') {
      setScreen(v === SHORT_CODE ? { id: 'main' } : { id: 'text', body: `Unknown code. Dial ${SHORT_CODE}.\n0 Back` });
      return;
    }
    if (v === '0') {
      setScreen(screen.id === 'main' ? { id: 'idle' } : { id: 'main' });
      return;
    }
    switch (screen.id) {
      case 'main':
        if (v === '1') setScreen({ id: 'danger' });
        else if (v === '2') setScreen({ id: 'caseCode' });
        else if (v === '3') setScreen({ id: 'services' });
        else if (v === '4') setScreen({ id: 'text', body: INFO_72H });
        return;
      case 'danger':
        if (v === '1') setScreen({ id: 'dangerInfo' });
        else if (v === '2') setScreen({ id: 'type', inDanger: false });
        return;
      case 'dangerInfo':
        if (v === '1') setScreen({ id: 'type', inDanger: true });
        return;
      case 'type': {
        const abuseType = ABUSE_TYPES[Number(v) - 1];
        if (abuseType) setScreen({ id: 'when', inDanger: screen.inDanger, abuseType });
        return;
      }
      case 'when': {
        const when = WHEN_OPTIONS[Number(v) - 1];
        if (when) setScreen({ id: 'confirm', inDanger: screen.inDanger, abuseType: screen.abuseType, when });
        return;
      }
      case 'confirm': {
        if (v === '2') {
          setScreen({ id: 'main' });
          return;
        }
        if (v !== '1') return;
        const { inDanger, abuseType, when } = screen;
        startTransition(async () => {
          const r = await ussdGetHelp({ inDanger, abuseType, when });
          if (!r.ok) {
            setScreen({
              id: 'text',
              body:
                r.error === 'rate_limited'
                  ? 'Too many requests. Try again later.\n0 Menu'
                  : 'Service unavailable. Call the helpline 7711.\n0 Menu',
            });
            return;
          }
          setScreen({
            id: 'text',
            body:
              `Request sent.\nCase: ${r.code}\nSecret code: ${r.linkCode}\nKeep both private. Use them in "Check my case" or to link an account.` +
              (r.urgentHealth ? '\nGo to a health centre today: free medicine within 72 hours.' : '') +
              '\n0 Menu',
          });
        });
        return;
      }
      case 'caseCode':
        if (v) setScreen({ id: 'caseSecret', code: v });
        return;
      case 'caseSecret': {
        const code = screen.code;
        startTransition(async () => {
          const r = await ussdCheckCase(code, v);
          if (!r.ok) {
            setScreen({ id: 'text', body: 'Case not found. Check both codes.\n0 Menu' });
            return;
          }
          const lines = r.needs.length
            ? r.needs.map((n) => `${n.need}: ${STATUS[n.status] ?? n.status}`).join('\n')
            : 'A case worker will contact you.';
          setScreen({ id: 'text', body: `Case ${r.open ? 'open' : 'closed'}\n${lines}\n0 Menu` });
        });
        return;
      }
      case 'services': {
        const kind = SERVICE_KINDS[Number(v) - 1];
        if (!kind) return;
        startTransition(async () => {
          const list = await ussdServices(kind);
          const body = list.length
            ? list.map((s, i) => `${i + 1}. ${s.name}${s.open24h ? ' (24h)' : ''}${s.phone ? `\n   ${s.phone}` : ''}`).join('\n')
            : 'No service listed yet.';
          setScreen({ id: 'text', body: `${body}\n0 Menu` });
        });
        return;
      }
      case 'text':
        return;
    }
  }

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

  return (
    <div className="mx-auto w-full max-w-[300px] rounded-[2.5rem] border-4 border-ink/80 bg-ink/90 p-4 shadow-lg">
      <div
        className="min-h-56 whitespace-pre-wrap rounded-xl bg-[#c9d8b6] p-3 font-mono text-[13px] leading-snug text-[#1f2a17]"
        aria-live="polite"
        role="status"
      >
        {pending ? 'Please wait…' : screenText(screen)}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!pending) send();
        }}
      >
        <label className="sr-only" htmlFor="ussd-input">
          Reply
        </label>
        <input
          id="ussd-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          autoComplete="off"
          className="h-10 min-w-0 flex-1 rounded-lg bg-[#e6eedb] px-2 font-mono text-sm text-[#1f2a17] outline-none focus:ring-2 focus:ring-brand"
        />
        <button type="submit" disabled={pending} className="h-10 rounded-lg bg-mint px-3 text-sm font-semibold text-ink">
          Send
        </button>
      </form>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setInput((s) => s + k)}
            className="h-10 rounded-lg bg-surface/90 font-mono text-base font-semibold text-ink active:opacity-70"
          >
            {k}
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setInput((s) => s.slice(0, -1))} className="h-9 rounded-lg bg-surface/70 text-sm text-ink">
          Delete
        </button>
        <button
          type="button"
          onClick={() => {
            setInput('');
            setScreen({ id: 'idle' });
          }}
          className="h-9 rounded-lg bg-sos/90 text-sm font-semibold text-brand-fg"
        >
          End
        </button>
      </div>
    </div>
  );
}
