import type { CaseStatus, LegalQuestion } from '@/lib/contract';
import type { AlertSummary, DashboardSource, InboxItem, TrailPoint } from './types';

/**
 * Demo data for the dashboard (DASHBOARD_DEMO=true, or no Supabase configured).
 * Made-up cases only. State lives in memory and resets on reload.
 */
const start = Date.now();
const iso = (minsAgo: number) => new Date(start - minsAgo * 60_000).toISOString();

const items: InboxItem[] = [
  {
    referralId: 'demo-ref-1',
    reportId: 'demo-rep-1',
    caseCode: 'SS-4821',
    abuseType: 'physical',
    urgency: 'high',
    status: 'received',
    consent: 'want_help',
    description:
      'Repeated threats and physical assault at home over the last month. Asking for legal protection and a medical check.',
    occurredAt: iso(60 * 20),
    createdAt: iso(42),
    updatedAt: iso(42),
    locationLabel: 'Kirkos, Addis Ababa',
    note: null,
    fromSos: false,
  },
  {
    referralId: 'demo-ref-2',
    reportId: 'demo-rep-2',
    caseCode: 'SS-7310',
    abuseType: null,
    urgency: 'high',
    status: 'contacted',
    consent: 'record_only',
    description: '',
    occurredAt: iso(60 * 3),
    createdAt: iso(60 * 3),
    updatedAt: iso(50),
    locationLabel: null,
    note: 'Called back from a safe number; visit planned for tomorrow morning.',
    fromSos: true,
  },
  {
    referralId: 'demo-ref-3',
    reportId: 'demo-rep-3',
    caseCode: 'SS-5104',
    abuseType: 'online',
    urgency: 'medium',
    status: 'supported',
    consent: 'want_help',
    description: 'Online harassment and threats to share private photos.',
    occurredAt: iso(60 * 48),
    createdAt: iso(60 * 30),
    updatedAt: iso(60 * 6),
    locationLabel: null,
    note: 'Account reported; legal aid appointment booked.',
    fromSos: false,
  },
  {
    referralId: 'demo-ref-4',
    reportId: 'demo-rep-4',
    caseCode: 'SS-2296',
    abuseType: 'economic',
    urgency: 'low',
    status: 'closed',
    consent: 'want_help',
    description: 'Salary taken every month; not allowed to work outside the house.',
    occurredAt: iso(60 * 24 * 20),
    createdAt: iso(60 * 24 * 9),
    updatedAt: iso(60 * 24 * 2),
    locationLabel: 'Yeka, Addis Ababa',
    note: 'Counseling done; case closed at her request.',
    fromSos: false,
  },
];

/** A trail that grows every 15 s, so the live map can be tried. */
export function demoTrail(): TrailPoint[] {
  const elapsed = Date.now() - start;
  const steps = 6 + Math.floor(elapsed / 15_000);
  return Array.from({ length: steps }, (_, i) => ({
    lat: 9.0108 + i * 0.0009 + Math.sin(i / 2) * 0.0004,
    lng: 38.7613 + i * 0.0011,
    at: new Date(Date.now() - (steps - 1 - i) * 30_000).toISOString(),
  }));
}

const safeAlert: AlertSummary = {
  id: 'demo-alt-2',
  trigger: 'button',
  status: 'safe',
  startedAt: iso(180),
  endedAt: iso(140),
  trail: [
    { lat: 9.0331, lng: 38.7905, at: iso(180) },
    { lat: 9.0322, lng: 38.7891, at: iso(170) },
    { lat: 9.0318, lng: 38.7874, at: iso(150) },
  ],
};

const questions: LegalQuestion[] = [
  {
    id: 'demo-lq-1',
    code: 'Q-7315',
    language: 'en',
    question: 'Can I get a protection order if my husband keeps threatening me? We have two children.',
    aiAnswer: null,
    status: 'open',
    lawyerAnswer: null,
    answeredBy: null,
    createdAt: iso(40),
  },
  {
    id: 'demo-lq-2',
    code: 'Q-2096',
    language: 'am',
    question: 'ባለቤቴ ቤቱ የእኔ ብቻ ነው ይላል። በትዳር ውስጥ የገዛነው ቤት ላይ መብት አለኝ?',
    aiAnswer:
      'በተሻሻለው የቤተሰብ ሕግ አንቀጽ 62 መሠረት በትዳር ጊዜ የተገኘ ገቢና በዚያ የተገዛ ንብረት የሁለቱም የጋራ ንብረት ነው። ይህ አጠቃላይ መረጃ ነው፤ የሕግ ምክር አይደለም።',
    status: 'open',
    lawyerAnswer: null,
    answeredBy: null,
    createdAt: iso(190),
  },
  {
    id: 'demo-lq-3',
    code: 'Q-5521',
    language: 'en',
    question: 'My parents want me to marry next month. I am 16. What can I do?',
    aiAnswer: null,
    status: 'answered',
    lawyerAnswer:
      'Under the Revised Family Code (Art. 7) nobody under 18 may marry, and a marriage needs your free consent (Art. 6). You can ask the women and children unit at the nearest police station or a free legal aid center to stop it. You do not need your parents to come with you.',
    answeredBy: 'demo-lawyer',
    createdAt: iso(60 * 26),
  },
];

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

export const demoSource: DashboardSource = {
  mode: 'demo',
  async me() {
    return { email: 'demo.caseworker@safeher.test', role: 'caseworker', serviceName: 'Demo One-Stop Center' };
  },
  async signIn() {},
  async signOut() {},
  async inbox() {
    await wait();
    return items.map((i) => ({ ...i }));
  },
  async item(id) {
    await wait();
    const found = items.find((i) => i.referralId === id);
    return found ? { ...found } : null;
  },
  async updateStatus(id, status: CaseStatus, note) {
    await wait();
    const found = items.find((i) => i.referralId === id);
    if (!found) throw new Error('not_found');
    found.status = status;
    if (note !== undefined) found.note = note;
    found.updatedAt = new Date().toISOString();
    return { ...found };
  },
  async evidence() {
    await wait();
    return [];
  },
  async alerts() {
    await wait(150);
    return [
      { id: 'demo-alt-1', trigger: 'power', status: 'active', startedAt: iso(12), endedAt: null, trail: demoTrail() },
      safeAlert,
    ];
  },
  async alertAudio() {
    await wait();
    return [];
  },
  watchAlerts(onChange) {
    const id = setInterval(onChange, 15_000);
    return () => clearInterval(id);
  },
  async questions() {
    await wait();
    return questions.map((q) => ({ ...q }));
  },
  async answerQuestion(id, lawyerAnswer, status) {
    await wait();
    const found = questions.find((q) => q.id === id);
    if (!found) throw new Error('not_found');
    Object.assign(found, { lawyerAnswer, status, answeredBy: 'demo-lawyer' });
    return { ...found };
  },
};

export const DEMO_TRACKING_TOKEN = 'demo-track-token-01';
