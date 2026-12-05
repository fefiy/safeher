import {
  MOCK_GUIDE_RESPONSE,
  MOCK_LEGAL_QUESTIONS,
  MOCK_RIGHTS_RESPONSE,
  MOCK_REPORTS,
  MOCK_SERVICES,
  type CaseStatus,
  type GeoPoint,
  type GetReportByCaseCodeResponse,
  type GuideResponse,
  type LegalQuestion,
  type RightsAskResponse,
  type Report,
  type Service,
  type TrustedContact,
} from './contract';
import { ApiError } from './errors';
import type { SafeHerApi } from './types';
import { distanceMeters } from '../utils/geo';

/**
 * In-memory mock of the Track C API, built on the mock data in web/lib/contract.ts.
 * The mock OTP code is always 123456. Nothing here is persisted.
 */
export const MOCK_OTP_CODE = '123456';

const wait = (ms = 350) => new Promise<void>((r) => setTimeout(r, ms));

const reports: Report[] = [...MOCK_REPORTS];
const referrals: Array<{
  id: string;
  reportId: string;
  serviceId: string;
  status: CaseStatus;
  updatedAt: string;
  note: string | null;
}> = [
  {
    id: 'ref-1',
    reportId: 'rep-1',
    serviceId: 'srv-2',
    status: 'contacted',
    updatedAt: '2026-11-26T12:00:00Z',
    note: null,
  },
];

function newCaseCode() {
  let code: string;
  do {
    code = `SS-${Math.floor(1000 + Math.random() * 9000)}`;
  } while (reports.some((r) => r.caseCode === code));
  return code;
}

function withDistance(point: GeoPoint, services: Service[]): Service[] {
  return services
    .map((s) => ({ ...s, distanceMeters: Math.round(distanceMeters(point, s.location)) }))
    .sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0));
}

const DANGER_WORDS = /(danger|kill|knife|gun|right now|help me|ይገድለኛል|አደጋ|balaa|ajjeesa|ይቐትለኒ)/i;

const legalQuestions: LegalQuestion[] = [
  ...MOCK_LEGAL_QUESTIONS,
  {
    id: 'lq-2',
    code: 'Q-5521',
    language: 'en',
    question: 'My parents want me to marry next month. I am 16. What can I do?',
    aiAnswer: null,
    status: 'answered',
    lawyerAnswer:
      'Under the Revised Family Code (Art. 7) nobody under 18 may marry, and a marriage needs your free consent (Art. 6). You can ask the women and children unit at a police station or a free legal aid center to stop it.',
    answeredBy: null,
    createdAt: '2026-11-25T09:00:00Z',
  },
];

/** Words that the mock "knows" an article for (violence at home → Art. 564). */
const MOCK_LAW_WORDS = /(beat|hit|husband|partner|violence|ይደበድበኛል|ባለቤቴ|rukuta|abbaan manaa|ይወቕዓኒ|ሰብኣየይ)/i;

function mockRightsReply(text: string): RightsAskResponse {
  if (DANGER_WORDS.test(text)) {
    return { type: 'sos' };
  }
  if (MOCK_LAW_WORDS.test(text)) {
    return MOCK_RIGHTS_RESPONSE;
  }
  return { type: 'fallback', suggestedServiceIds: MOCK_SERVICES.filter((s) => s.category === 'legal').map((s) => s.id) };
}

function mockGuideReply(message: string): GuideResponse {
  if (DANGER_WORDS.test(message)) {
    return {
      reply:
        'Your safety comes first. If you are in danger right now, hold the SOS button for 3 seconds. Your contacts will be alerted silently.',
      suggestedServiceIds: ['srv-4'],
      showSOS: true,
    };
  }
  return MOCK_GUIDE_RESPONSE;
}

async function mock<T>(fn: () => T): Promise<T> {
  await wait();
  return fn();
}

const MOCK_TRANSCRIPTS: Record<string, string> = {
  am: 'ባለቤቴ ትናንት ማታ ደበደበኝ።',
  om: 'Abbaan manaa koo edda galgala na rukute.',
  ti: 'ሰብኣየ ትማሊ ምሸት ወቒዑኒ።',
  en: 'My husband hit me last night.',
};

export const mockApi: SafeHerApi = {
  sendOtp: () => mock(() => ({ sent: true, expiresInSeconds: 300 })),

  verifyOtp: (body) =>
    mock(() => {
      if (body.code !== MOCK_OTP_CODE) {
        throw new ApiError('invalid');
      }
      return {
        user: {
          id: 'usr-demo-1',
          phone: body.phone,
          name: body.name ?? null,
          language: body.language,
          createdAt: new Date().toISOString(),
        },
        token: 'mock-token',
      };
    }),

  saveContacts: (body) =>
    mock(() => ({
      contacts: body.contacts.map(
        (c, i): TrustedContact => ({
          id: `tc-${i + 1}`,
          userId: body.userId,
          name: c.name,
          phone: c.phone,
          order: c.order,
          confirmed: false,
        }),
      ),
    })),

  uploadEvidence: () => mock(() => ({ path: `evidence/mock/${Date.now()}.jpg`, uploadToken: 'mock-upload-token' })),

  createReport: (body) =>
    mock(() => {
      const report: Report = {
        id: `rep-${reports.length + 1}`,
        caseCode: newCaseCode(),
        userId: body.userId ?? null,
        abuseType: body.abuseType,
        description: body.description,
        occurredAt: body.occurredAt,
        location: body.location ?? null,
        locationLabel: body.locationLabel ?? null,
        consent: body.consent,
        urgency: 'medium',
        status: 'received',
        createdAt: new Date().toISOString(),
      };
      reports.push(report);
      return { report, caseCode: report.caseCode };
    }),

  getReport: (caseCode) =>
    mock((): GetReportByCaseCodeResponse => {
      const report = reports.find((r) => r.caseCode === caseCode.toUpperCase());
      if (!report) {
        throw new ApiError('not_found');
      }
      return {
        report: {
          caseCode: report.caseCode,
          abuseType: report.abuseType,
          consent: report.consent,
          urgency: report.urgency,
          status: report.status,
          createdAt: report.createdAt,
        },
        referrals: referrals
          .filter((r) => r.reportId === report.id)
          .map((r) => {
            const service = MOCK_SERVICES.find((s) => s.id === r.serviceId);
            return {
              id: r.id,
              serviceName: service?.name ?? '',
              serviceCategory: service?.category ?? 'legal',
              status: r.status,
              updatedAt: r.updatedAt,
              note: r.note,
            };
          }),
      };
    }),

  speechToText: (_file, language) =>
    mock(() => ({ text: MOCK_TRANSCRIPTS[language] ?? MOCK_TRANSCRIPTS.en, language })),

  nearbyServices: (point, category) =>
    mock(() => ({
      services: withDistance(
        point,
        category ? MOCK_SERVICES.filter((s) => s.category === category) : MOCK_SERVICES,
      ),
    })),

  createReferral: (body) =>
    mock(() => {
      const report = body.reportId
        ? reports.find((r) => r.id === body.reportId)
        : reports.find((r) => r.caseCode === body.caseCode?.toUpperCase());
      if (!report) {
        throw new ApiError('not_found');
      }
      const referral = {
        id: `ref-${referrals.length + 1}`,
        reportId: report.id,
        serviceId: body.serviceId,
        status: 'received' as const,
        updatedAt: new Date().toISOString(),
        note: body.note ?? null,
      };
      referrals.push(referral);
      return { referral };
    }),

  guide: (body) => mock(() => mockGuideReply(body.message)),

  rightsAsk: (body) => mock(() => mockRightsReply(body.text)),

  createLegalQuestion: (body) =>
    mock(() => {
      let code: string;
      do {
        code = `Q-${Math.floor(1000 + Math.random() * 9000)}`;
      } while (legalQuestions.some((q) => q.code === code));
      const question: LegalQuestion = {
        id: `lq-${legalQuestions.length + 1}`,
        code,
        language: body.language,
        question: body.question,
        aiAnswer: body.aiAnswer ?? null,
        status: 'open',
        lawyerAnswer: null,
        answeredBy: null,
        createdAt: new Date().toISOString(),
      };
      legalQuestions.push(question);
      return { code, question };
    }),

  getLegalQuestion: (code) =>
    mock(() => {
      const question = legalQuestions.find((q) => q.code === code.toUpperCase());
      if (!question) {
        throw new ApiError('not_found');
      }
      return { question: { ...question } };
    }),
};
