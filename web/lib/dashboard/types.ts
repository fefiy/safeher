import type {
  AbuseType,
  AlertStatus,
  AlertTrigger,
  CaseStatus,
  ConsentChoice,
  LegalQuestion,
  UrgencyLevel,
} from '@/lib/contract';

/** One row in the caseworker inbox = one referral of a report to this service. */
export interface InboxItem {
  referralId: string;
  reportId: string;
  caseCode: string;
  abuseType: AbuseType | null;
  urgency: UrgencyLevel;
  status: CaseStatus;
  consent: ConsentChoice;
  description: string;
  occurredAt: string | null;
  createdAt: string;
  updatedAt: string;
  locationLabel: string | null;
  note: string | null;
  /** Draft created automatically from an SOS recording. */
  fromSos: boolean;
}

export interface TrailPoint {
  lat: number;
  lng: number;
  at: string;
}

export interface AlertSummary {
  id: string;
  trigger: AlertTrigger;
  status: AlertStatus;
  startedAt: string;
  endedAt: string | null;
  trail: TrailPoint[];
}

export interface EvidenceItem {
  kind: 'photo' | 'audio';
  url: string;
  label: string;
}

export interface StaffProfile {
  email: string;
  role: 'caseworker' | 'lawyer';
  serviceName: string | null;
}

export interface DashboardSource {
  mode: 'demo' | 'live';
  me(): Promise<StaffProfile | null>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  inbox(): Promise<InboxItem[]>;
  item(referralId: string): Promise<InboxItem | null>;
  updateStatus(referralId: string, status: CaseStatus, note?: string): Promise<InboxItem>;
  evidence(referralId: string): Promise<EvidenceItem[]>;
  alerts(): Promise<AlertSummary[]>;
  alertAudio(alertId: string): Promise<EvidenceItem[]>;
  /** Calls back whenever alerts or locations change. Returns an unsubscribe function. */
  watchAlerts(onChange: () => void): () => void;
  /** Lawyers: anonymous legal questions (SPEC M7). */
  questions(): Promise<LegalQuestion[]>;
  answerQuestion(id: string, lawyerAnswer: string, status: 'answered' | 'referred'): Promise<LegalQuestion>;
}

export const STATUS_ORDER: CaseStatus[] = ['received', 'contacted', 'supported', 'closed'];
export const URGENCY_ORDER: UrgencyLevel[] = ['high', 'medium', 'low'];
