/**
 * SafeHer (Silent Shield) — Shared API Contract & Mock Data
 * Single source of truth for request/response shapes between mobile/, web/, and rag/.
 */

export type Language = 'en' | 'am' | 'om' | 'ti';

export type AbuseType = 'physical' | 'sexual' | 'emotional' | 'economic' | 'online';

export type ConsentChoice = 'record_only' | 'want_help';

export type UrgencyLevel = 'high' | 'medium' | 'low';

export type CaseStatus = 'received' | 'contacted' | 'supported' | 'closed';

export type ServiceCategory = 'health' | 'legal' | 'psychosocial' | 'protection';

export type AlertTrigger = 'button' | 'power' | 'codeword';

export type AlertStatus = 'active' | 'safe' | 'closed';

export type StaffRole = 'caseworker' | 'lawyer';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface User {
  id: string;
  phone: string;
  name: string | null;
  language: Language;
  createdAt: string;
}

export interface TrustedContact {
  id: string;
  userId: string;
  name: string;
  phone: string;
  order: 1 | 2 | 3;
  confirmed: boolean;
}

export interface Alert {
  id: string;
  userId: string;
  trigger: AlertTrigger;
  status: AlertStatus;
  trackingToken: string;
  startedAt: string;
  endedAt: string | null;
}

export interface AlertLocation {
  id: string;
  alertId: string;
  location: GeoPoint;
  recordedAt: string;
}

export interface Recording {
  id: string;
  alertId: string | null;
  reportId: string | null;
  filePath: string;
  signedUrl?: string;
  chunkNo: number;
  transcript: string | null;
  language: Language;
}

export interface Report {
  id: string;
  caseCode: string;
  userId: string | null;
  abuseType: AbuseType;
  description: string;
  occurredAt: string;
  location: GeoPoint | null;
  locationLabel?: string | null;
  consent: ConsentChoice;
  urgency: UrgencyLevel;
  status: CaseStatus;
  createdAt: string;
}

export interface Service {
  id: string;
  name: string;
  category: ServiceCategory;
  address: string;
  phone: string;
  hours: string;
  location: GeoPoint;
  distanceMeters?: number;
}

export interface Referral {
  id: string;
  reportId: string;
  serviceId: string;
  status: CaseStatus;
  updatedAt: string;
  note: string | null;
}

export interface LegalQuestion {
  id: string;
  code: string;
  language: Language;
  question: string;
  aiAnswer: string | null;
  status: 'open' | 'answered' | 'referred';
  lawyerAnswer: string | null;
  answeredBy: string | null;
  createdAt: string;
}

// ============================================================================
// Endpoint Request & Response Contracts
// ============================================================================

export interface HealthResponse {
  ok: boolean;
  service: 'safeher-web';
  version: string;
  timestamp: string;
}

// Auth
export interface SendOtpRequest {
  phone: string;
  language: Language;
}
export interface SendOtpResponse {
  sent: boolean;
  expiresInSeconds: number;
}

export interface VerifyOtpRequest {
  phone: string;
  code: string;
  pin: string;
  language: Language;
  name?: string;
}
export interface VerifyOtpResponse {
  user: User;
  token: string;
}

// Contacts
export interface SaveContactsRequest {
  userId: string;
  contacts: Array<{
    name: string;
    phone: string;
    order: 1 | 2 | 3;
  }>;
  /**
   * True when the phone will text new contacts itself from her SIM (free, works for
   * any number). The server then returns the texts in `confirmSms` instead of sending.
   */
  smsFromPhone?: boolean;
}
/** A text for the phone to send from her SIM. */
export interface PhoneSms {
  phone: string;
  text: string;
}
export interface SaveContactsResponse {
  contacts: TrustedContact[];
  /** Only with smsFromPhone: the confirmation texts the phone should send. */
  confirmSms?: PhoneSms[];
}
/** Numbers the phone could not text: the server sends these through AfroMessage. */
export interface SmsFallbackRequest {
  phones: string[];
}
export interface SmsFallbackResponse {
  sent: number;
}

// Alerts (SOS)
export interface CreateAlertRequest {
  userId: string;
  trigger: AlertTrigger;
  location?: GeoPoint;
  /** The phone texts the tracking link itself; failures go to /api/alerts/:id/sms-fallback. */
  smsFromPhone?: boolean;
}
export interface CreateAlertResponse {
  alert: Alert;
  trackingUrl: string;
  smsDispatched: number;
}

export interface AlertLocationRequest {
  location: GeoPoint;
  recordedAt?: string;
}
export interface AlertLocationResponse {
  ok: boolean;
  locationId: string;
}

export interface AlertAudioResponse {
  ok: boolean;
  recordingId: string;
  chunkNo: number;
}

export interface AlertSafeRequest {
  pin: string;
  /** The phone already sent "I'm safe" from her SIM; the server texts only smsFailedPhones. */
  smsFromPhone?: boolean;
  smsFailedPhones?: string[];
}
export interface AlertSafeResponse {
  ok: boolean;
  alert: Alert;
  draftReportCaseCode?: string;
}

// Reports
export interface CreateReportRequest {
  userId?: string | null;
  abuseType: AbuseType;
  description: string;
  occurredAt: string;
  location?: GeoPoint | null;
  locationLabel?: string | null;
  consent: ConsentChoice;
  evidencePaths?: string[];
  evidenceTokens?: string[];
}
export interface CreateReportResponse {
  report: Report;
  caseCode: string;
  referralToken?: string;
}

// Evidence upload (multipart field `file`; stored in the private `evidence` bucket).
// Returns the storage path and an HMAC uploadToken proving upload ownership.
export interface UploadEvidenceResponse {
  path: string;
  uploadToken: string;
}

export interface GetReportByCaseCodeResponse {
  report: Pick<
    Report,
    'caseCode' | 'abuseType' | 'consent' | 'urgency' | 'status' | 'createdAt'
  >;
  referrals: Array<{
    id: string;
    serviceName: string;
    serviceCategory: ServiceCategory;
    status: CaseStatus;
    updatedAt: string;
    note: string | null;
  }>;
}

// Services & Referrals
export interface NearbyServicesResponse {
  services: Service[];
}

// Send either reportId (right after submitting, with reportToken) or caseCode (she typed it in later).
export interface CreateReferralRequest {
  reportId?: string;
  caseCode?: string;
  reportToken?: string;
  serviceId: string;
  note?: string;
}
export interface CreateReferralResponse {
  referral: Referral;
}

export interface UpdateReferralRequest {
  status: CaseStatus;
  note?: string;
}
export interface UpdateReferralResponse {
  referral: Referral;
}

// Speech-to-text & AI Help Guide
export interface SttResponse {
  text: string;
  language: Language;
}

export interface GuideMessage {
  role: 'user' | 'assistant';
  content: string;
}
export interface GuideRequest {
  message: string;
  language: Language;
  history?: GuideMessage[];
  location?: GeoPoint;
}
export interface GuideResponse {
  reply: string;
  suggestedServiceIds: string[];
  showSOS: boolean;
}

// Know your rights (RAG + Ask a lawyer)
export interface RightsAskRequest {
  text: string;
  language: Language;
  /** Used only to pick nearby free legal aid when there is no good match. */
  location?: GeoPoint;
}
export interface RightsCitation {
  lawName: string;
  article: string;
  title: string;
  excerpt: string;
}
export type RightsAskResponse =
  | { type: 'sos' }
  | { type: 'fallback'; suggestedServiceIds: string[] }
  | { type: 'answer'; text: string; citations: RightsCitation[] };

export interface CreateLegalQuestionRequest {
  question: string;
  language: Language;
  aiAnswer?: string;
}
export interface CreateLegalQuestionResponse {
  code: string;
  question: LegalQuestion;
}

export interface GetLegalQuestionResponse {
  /** Public view by code: answeredBy is always null. */
  question: LegalQuestion;
}

export interface ListLegalQuestionsResponse {
  questions: LegalQuestion[];
}

export interface AnswerLegalQuestionRequest {
  lawyerAnswer: string;
  /** 'referred' = sent on to a legal aid service. Default 'answered'. */
  status?: 'answered' | 'referred';
}

export interface AnswerLegalQuestionResponse {
  question: LegalQuestion;
}

// ============================================================================
// Mock Data (used by Track A & Track D before Supabase & API routes are wired)
// ============================================================================

export const MOCK_SERVICES: Service[] = [
  {
    id: 'srv-1',
    name: 'Gandhi Memorial One-Stop Center',
    category: 'health',
    address: 'Kirkos Sub-city, Addis Ababa',
    phone: '+251115518185',
    hours: '24/7',
    location: { lat: 9.0054, lng: 38.7578 },
    distanceMeters: 1200,
  },
  {
    id: 'srv-2',
    name: 'EWLA (Ethiopian Women Lawyers Association)',
    category: 'legal',
    address: 'Bole Road, Addis Ababa',
    phone: '+251115507774',
    hours: 'Mon–Fri 8:30 AM – 5:00 PM',
    location: { lat: 8.9974, lng: 38.7868 },
    distanceMeters: 2100,
  },
  {
    id: 'srv-3',
    name: 'AWSAD Safe House & Psychosocial Support',
    category: 'psychosocial',
    address: 'Yeka Sub-city, Addis Ababa',
    phone: '+251116638901',
    hours: '24/7 Hotline',
    location: { lat: 9.0331, lng: 38.7905 },
    distanceMeters: 3400,
  },
  {
    id: 'srv-4',
    name: 'Addis Ababa Police Women & Children Unit',
    category: 'protection',
    address: 'Arada Sub-city, Addis Ababa',
    phone: '+251111550111',
    hours: '24/7',
    location: { lat: 9.0358, lng: 38.7512 },
    distanceMeters: 2800,
  },
];

export const MOCK_REPORTS: Report[] = [
  {
    id: 'rep-1',
    caseCode: 'SS-4821',
    userId: null,
    abuseType: 'physical',
    description: 'Repeated threats and physical assault at home; requesting legal protection.',
    occurredAt: '2026-11-26T09:30:00Z',
    location: { lat: 9.0108, lng: 38.7613 },
    locationLabel: 'Kirkos, Addis Ababa',
    consent: 'want_help',
    urgency: 'high',
    status: 'contacted',
    createdAt: '2026-11-26T10:00:00Z',
  },
  {
    id: 'rep-2',
    caseCode: 'SS-5104',
    userId: null,
    abuseType: 'online',
    description: 'Online harassment and non-consensual photo threats.',
    occurredAt: '2026-11-25T18:00:00Z',
    location: null,
    consent: 'record_only',
    urgency: 'medium',
    status: 'received',
    createdAt: '2026-11-25T20:15:00Z',
  },
];

export const MOCK_ALERTS: Alert[] = [
  {
    id: 'alt-1',
    userId: 'usr-demo-1',
    trigger: 'power',
    status: 'active',
    trackingToken: 'demo-track-token-01',
    startedAt: '2026-11-26T11:10:00Z',
    endedAt: null,
  },
];

export const MOCK_LEGAL_QUESTIONS: LegalQuestion[] = [
  {
    id: 'lq-1',
    code: 'Q-7315',
    language: 'en',
    question: 'Can I get a restraining or protection order if my spouse threatens me?',
    aiAnswer: null,
    status: 'open',
    lawyerAnswer: null,
    answeredBy: null,
    createdAt: '2026-11-26T10:45:00Z',
  },
];

export const MOCK_GUIDE_RESPONSE: GuideResponse = {
  reply:
    'I am here with you. Are you in a safe place right now? If you are injured or in immediate danger, please hold SOS. If you want free legal protection or medical care, I can connect you to a trusted center nearby.',
  suggestedServiceIds: ['srv-1', 'srv-2'],
  showSOS: false,
};

export const MOCK_RIGHTS_RESPONSE: RightsAskResponse = {
  type: 'answer',
  text: 'Under Article 564 of the Ethiopian Criminal Code (Proclamation 414/2004), violence against a marriage partner or person cohabiting in an irregular union is a punishable offense. You can seek medical documentation at a One-Stop Center and request legal support from EWLA or the Police Women & Children Unit. General information, not legal advice.',
  citations: [
    {
      lawName: 'Criminal Code (Proclamation 414/2004)',
      article: 'Art. 564',
      title: 'Violence against a marriage partner or a person cohabiting in an irregular union',
      excerpt:
        'The relevant provisions of injury to body and health apply to a person who, by doing violence to a marriage partner or a person cohabiting in an irregular union, causes grave or common injury to his or her physical or mental health.',
    },
  ],
};
