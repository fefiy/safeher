import {
  MOCK_GUIDE_RESPONSE,
  MOCK_REPORTS,
  MOCK_SERVICES,
  type CaseStatus,
  type GeoPoint,
  type GetReportByCaseCodeResponse,
  type GuideResponse,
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

  uploadEvidence: () => mock(() => ({ path: `evidence/mock/${Date.now()}.jpg` })),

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
};
