import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { filter, fakeDb, type Query } from './fake-db';

const dbState = {
  responder: (() => ({ data: null })) as (q: Query) => { data?: unknown; error?: { code?: string; message?: string } | null },
  authUser: null as { id: string; email?: string } | null,
  signedUrlPrefix: 'https://signed.example/',
};

vi.mock('@/lib/server/supabase', () => ({
  EVIDENCE_BUCKET: 'evidence',
  signedEvidenceUrl: vi.fn(async (path: string) => `${dbState.signedUrlPrefix}${path}`),
  db: () => {
    const { db } = fakeDb((q) => dbState.responder(q));
    return {
      ...db,
      from: (table: string) => {
        const b = db.from(table) as Record<string, unknown>;
        b.upsert = (payload: unknown) => {
          const orig = b.select;
          b.select = (...args: unknown[]) => {
            (b.insert as (p: unknown) => unknown)(payload);
            return (orig as (...a: unknown[]) => unknown)(...args);
          };
          return b;
        };
        return b;
      },
      auth: {
        getUser: vi.fn(async (token: string) => {
          if (token === 'valid-staff-token' && dbState.authUser) {
            return { data: { user: dbState.authUser }, error: null };
          }
          return { data: { user: null }, error: { message: 'invalid' } };
        }),
      },
      storage: {
        from: () => ({
          upload: vi.fn(async () => ({ error: null })),
        }),
      },
    };
  },
}));

vi.mock('@/lib/mfa', () => ({
  MFA_API: '/api/staff-2fa',
  staffMfaRequired: () => false,
  staffMfaRequiredClient: false,
  mfaUrl: (n: string) => n,
}));

vi.mock('@/lib/server/reports', () => ({
  createUniqueCaseCode: vi.fn(async () => 'SS-482190'),
  labelUrgency: vi.fn(async () => 'high'),
}));

import { normalizeQuestionCode as normalizePhoneQuestionCode } from '@/lib/phone';
import { normalizeQuestionCode as normalizeWebQuestionCode } from '@/lib/legal-questions';
import { issueScopedToken, issueToken, requireStaff, verifyScopedToken } from '@/lib/server/auth';
import { resetRateLimits } from '@/lib/server/rateLimit';
import { createReportBody } from '@/lib/server/schemas';
import { POST as uploadEvidence } from '@/app/api/evidence/route';
import { POST as createReport } from '@/app/api/reports/route';
import { GET as getReportByCaseCode } from '@/app/api/reports/[caseCode]/route';
import { POST as createReferral } from '@/app/api/referrals/route';
import { GET as getReferralEvidence } from '@/app/api/dashboard/referrals/[id]/evidence/route';

const REPORT_ID = '11111111-1111-4111-8111-111111111111';
const SERVICE_ID = '22222222-2222-4222-8222-222222222222';
const REFERRAL_ID = '33333333-3333-4333-8333-333333333333';
const USER_ID = '44444444-4444-4444-8444-444444444444';
const OTHER_USER_ID = '55555555-5555-4555-8555-555555555555';
const ORG_ID = '66666666-6666-4666-8666-666666666666';

beforeEach(() => {
  process.env.SESSION_SECRET = 'test-session-secret-0123456789';
  resetRateLimits();
  dbState.authUser = null;
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('scoped HMAC tokens', () => {
  test('enforces scope, subject, signature, and TTL', () => {
    const now = 1_700_000_000_000;
    const tok = issueScopedToken('evidence', 'reports/2026-12-05/a.jpg|anon', now);
    expect(verifyScopedToken('evidence', tok, 'reports/2026-12-05/a.jpg|anon', 3600, now)).toBe(true);
    expect(verifyScopedToken('report', tok, 'reports/2026-12-05/a.jpg|anon', 3600, now)).toBe(false);
    expect(verifyScopedToken('evidence', tok, 'reports/2026-12-05/b.jpg|anon', 3600, now)).toBe(false);
    expect(verifyScopedToken('evidence', tok, 'reports/2026-12-05/a.jpg|user1', 3600, now)).toBe(false);
    expect(verifyScopedToken('evidence', tok, 'reports/2026-12-05/a.jpg|anon', 60, now + 120_000)).toBe(false);
  });
});

describe('evidence upload binding and path traversal protection', () => {
  test('schema rejects .. traversal and double slashes', () => {
    const base = {
      abuseType: 'physical',
      description: 'x',
      occurredAt: '2026-12-05T09:30:00.000Z',
      consent: 'want_help',
    };
    expect(() => createReportBody.parse({ ...base, evidencePaths: ['reports/2026-12-05/../secret.jpg'] })).toThrow();
    expect(() => createReportBody.parse({ ...base, evidencePaths: ['reports/2026-12-05//a.jpg'] })).toThrow();
    expect(() => createReportBody.parse({ ...base, evidencePaths: ['reports/2026-12-05/sub/a.jpg'] })).toThrow();
  });

  test('POST /api/reports rejects evidencePaths without matching HMAC upload tokens', async () => {
    const req = new Request('http://localhost/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        abuseType: 'physical',
        description: 'incident',
        occurredAt: '2026-12-05T09:30:00.000Z',
        consent: 'want_help',
        evidencePaths: ['reports/2026-12-05/victim.jpg'],
      }),
    });
    const res = await createReport(req);
    expect(res.status).toBe(403);
  });

  test('POST /api/reports rejects evidenceTokens belonging to another user', async () => {
    const victimToken = issueScopedToken('evidence', `reports/2026-12-05/victim.jpg|${OTHER_USER_ID}`);
    const attackerSession = issueToken(USER_ID);
    const req = new Request('http://localhost/api/reports', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${attackerSession}`,
      },
      body: JSON.stringify({
        userId: USER_ID,
        abuseType: 'physical',
        description: 'incident',
        occurredAt: '2026-12-05T09:30:00.000Z',
        consent: 'want_help',
        evidencePaths: ['reports/2026-12-05/victim.jpg'],
        evidenceTokens: [victimToken],
      }),
    });
    const res = await createReport(req);
    expect(res.status).toBe(403);
  });

  test('POST /api/evidence issues uploadToken accepted by POST /api/reports and returns referralToken', async () => {
    const form = new FormData();
    form.append('file', new Blob(['fake-image'], { type: 'image/jpeg' }), 'photo.jpg');
    const upRes = await uploadEvidence(new Request('http://localhost/api/evidence', { method: 'POST', body: form }));
    expect(upRes.status).toBe(201);
    const uploaded = (await upRes.json()) as { path: string; uploadToken: string };
    expect(uploaded.uploadToken).toBeTruthy();

    dbState.responder = (q) => {
      if (q.table === 'reports' && q.op === 'insert') {
        return {
          data: {
            id: REPORT_ID,
            case_code: 'SS-482190',
            user_id: null,
            abuse_type: 'physical',
            description: 'incident',
            occurred_at: '2026-12-05T09:30:00.000Z',
            lat: null,
            lng: null,
            location_label: null,
            consent: 'record_only',
            urgency: 'high',
            status: 'received',
            created_at: '2026-12-05T09:30:00.000Z',
          },
        };
      }
      return { data: null };
    };

    const repRes = await createReport(
      new Request('http://localhost/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          abuseType: 'physical',
          description: 'incident',
          occurredAt: '2026-12-05T09:30:00.000Z',
          consent: 'record_only',
          evidencePaths: [uploaded.path],
          evidenceTokens: [uploaded.uploadToken],
        }),
      }),
    );
    expect(repRes.status).toBe(201);
    const created = (await repRes.json()) as { referralToken?: string };
    expect(created.referralToken).toBeTruthy();
    expect(verifyScopedToken('report', created.referralToken!, REPORT_ID)).toBe(true);
  });
});

describe('POST /api/referrals authorization and service checks', () => {
  test('blocks anonymous reportId IDOR without reportToken', async () => {
    dbState.responder = (q) =>
      q.table === 'reports' ? { data: { id: REPORT_ID, consent: 'want_help', user_id: null } } : { data: null };

    const res = await createReferral(
      new Request('http://localhost/api/referrals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reportId: REPORT_ID, serviceId: SERVICE_ID }),
      }),
    );
    expect(res.status).toBe(403);
  });

  test('blocks user-owned report referral by another user even via reportId', async () => {
    dbState.responder = (q) =>
      q.table === 'reports' ? { data: { id: REPORT_ID, consent: 'want_help', user_id: OTHER_USER_ID } } : { data: null };

    const res = await createReferral(
      new Request('http://localhost/api/referrals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${issueToken(USER_ID)}` },
        body: JSON.stringify({ reportId: REPORT_ID, serviceId: SERVICE_ID }),
      }),
    );
    expect(res.status).toBe(404);
  });

  test('blocks unauthenticated caseCode flipping record_only to want_help', async () => {
    dbState.responder = (q) =>
      q.table === 'reports' ? { data: { id: REPORT_ID, consent: 'record_only', user_id: null } } : { data: null };

    const res = await createReferral(
      new Request('http://localhost/api/referrals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caseCode: 'SS-482190', serviceId: SERVICE_ID }),
      }),
    );
    expect(res.status).toBe(403);
  });

  test('rejects unapproved service or unverified organization', async () => {
    const token = issueScopedToken('report', REPORT_ID);
    dbState.responder = (q) => {
      if (q.table === 'reports') return { data: { id: REPORT_ID, consent: 'want_help', user_id: null } };
      if (q.table === 'services') return { data: { id: SERVICE_ID, org_id: ORG_ID, review_status: 'pending' } };
      return { data: null };
    };
    const res1 = await createReferral(
      new Request('http://localhost/api/referrals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reportId: REPORT_ID, reportToken: token, serviceId: SERVICE_ID }),
      }),
    );
    expect(res1.status).toBe(404);

    dbState.responder = (q) => {
      if (q.table === 'reports') return { data: { id: REPORT_ID, consent: 'want_help', user_id: null } };
      if (q.table === 'services') return { data: { id: SERVICE_ID, org_id: ORG_ID, review_status: 'approved' } };
      if (q.table === 'organizations') return { data: { status: 'suspended' } };
      return { data: null };
    };
    const res2 = await createReferral(
      new Request('http://localhost/api/referrals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reportId: REPORT_ID, reportToken: token, serviceId: SERVICE_ID }),
      }),
    );
    expect(res2.status).toBe(404);
  });
});

describe('GET /api/reports/[caseCode] leakage and ownership guards', () => {
  test('redacts internal provider notes, filters suggested referrals, and guards owned reports', async () => {
    const queries: Query[] = [];
    dbState.responder = (q) => {
      queries.push(q);
      if (q.table === 'reports') {
        return {
          data: {
            id: REPORT_ID,
            case_code: 'SS-482190',
            user_id: null,
            abuse_type: 'physical',
            consent: 'want_help',
            urgency: 'high',
            status: 'received',
            created_at: '2026-12-05T09:30:00.000Z',
          },
        };
      }
      if (q.table === 'referrals') {
        return {
          data: [
            {
              id: REFERRAL_ID,
              status: 'sent',
              updated_at: '2026-12-05T10:00:00.000Z',
              note: 'Internal clinical handoff note',
              added_by: 'provider',
              services: { name: 'Shelter A', category: 'protection' },
            },
            {
              id: '77777777-7777-4777-8777-777777777777',
              status: 'received',
              updated_at: '2026-12-05T09:40:00.000Z',
              note: 'Survivor contact note',
              added_by: 'survivor',
              services: { name: 'Clinic B', category: 'health' },
            },
          ],
        };
      }
      return { data: null };
    };

    const res = await getReportByCaseCode(new Request('http://localhost/api/reports/SS-482190'), {
      params: Promise.resolve({ caseCode: 'SS-482190' }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { referrals: Array<{ note: string | null }> };
    expect(body.referrals[0].note).toBeNull();
    expect(body.referrals[1].note).toBe('Survivor contact note');
    const refQuery = queries.find((q) => q.table === 'referrals')!;
    expect(filter(refQuery, 'neq', 'status')).toBe('suggested');
  });

  test('hides user-owned report from unauthenticated callers and handles malformed URI encoding', async () => {
    dbState.responder = (q) =>
      q.table === 'reports'
        ? { data: { id: REPORT_ID, case_code: 'SS-482190', user_id: USER_ID, consent: 'want_help' } }
        : { data: null };

    const res1 = await getReportByCaseCode(new Request('http://localhost/api/reports/SS-482190'), {
      params: Promise.resolve({ caseCode: 'SS-482190' }),
    });
    expect(res1.status).toBe(404);

    const resBad = await getReportByCaseCode(new Request('http://localhost/api/reports/%ZZ'), {
      params: Promise.resolve({ caseCode: '%ZZ' }),
    });
    expect(resBad.status).toBe(404);
  });
});

describe('staff authorization via profiles and evidence consent enforcement', () => {
  test('requireStaff authorizes from profiles and rejects survivors', async () => {
    dbState.authUser = { id: USER_ID };
    dbState.responder = (q) => {
      if (q.table === 'profiles') return { data: { id: USER_ID, role: 'survivor', org_id: ORG_ID, service_type: null } };
      return { data: null };
    };
    await expect(
      requireStaff(new Request('http://localhost', { headers: { Authorization: 'Bearer valid-staff-token' } })),
    ).rejects.toMatchObject({ code: 'forbidden' });

    dbState.responder = (q) => {
      if (q.table === 'profiles') return { data: { id: USER_ID, role: 'provider', org_id: ORG_ID, service_type: 'legal' } };
      if (q.table === 'services') return { data: [{ id: SERVICE_ID }] };
      return { data: null };
    };
    const staff = await requireStaff(
      new Request('http://localhost', { headers: { Authorization: 'Bearer valid-staff-token' } }),
    );
    expect(staff.role).toBe('lawyer');
    expect(staff.serviceIds).toEqual([SERVICE_ID]);
  });

  test('dashboard evidence enforces report consent and field-level description consent', async () => {
    dbState.authUser = { id: USER_ID };
    dbState.responder = (q) => {
      if (q.table === 'profiles') return { data: { id: USER_ID, role: 'provider', org_id: ORG_ID, service_type: 'health' } };
      if (q.table === 'services') return { data: [{ id: SERVICE_ID }] };
      if (q.table === 'referrals') {
        return {
          data: {
            service_id: SERVICE_ID,
            status: 'sent',
            need: 'health',
            added_by: 'triage',
            reports: { id: REPORT_ID, consent: 'record_only', case_manager_id: null, evidence_paths: ['reports/a.jpg'] },
          },
        };
      }
      return { data: null };
    };
    const resNoHelp = await getReferralEvidence(
      new Request('http://localhost', { headers: { Authorization: 'Bearer valid-staff-token' } }),
      { params: Promise.resolve({ id: REFERRAL_ID }) },
    );
    expect(resNoHelp.status).toBe(403);

    dbState.responder = (q) => {
      if (q.table === 'profiles') return { data: { id: USER_ID, role: 'provider', org_id: ORG_ID, service_type: 'health' } };
      if (q.table === 'services') return { data: [{ id: SERVICE_ID }] };
      if (q.table === 'referrals') {
        return {
          data: {
            service_id: SERVICE_ID,
            status: 'sent',
            need: 'health',
            added_by: 'triage',
            reports: { id: REPORT_ID, consent: 'want_help', case_manager_id: null, evidence_paths: ['reports/a.jpg'] },
          },
        };
      }
      if (q.table === 'consents') return { data: [{ fields: ['what_happened'] }] };
      return { data: null };
    };
    const resNoDescConsent = await getReferralEvidence(
      new Request('http://localhost', { headers: { Authorization: 'Bearer valid-staff-token' } }),
      { params: Promise.resolve({ id: REFERRAL_ID }) },
    );
    expect(resNoDescConsent.status).toBe(403);
  });
});

describe('question code normalization consistency', () => {
  test('supports both mobile numeric codes and website alphanumeric codes safely', () => {
    expect(normalizePhoneQuestionCode('Q-A7B9C2')).toBe('Q-A7B9C2');
    expect(normalizePhoneQuestionCode('q7315')).toBe('Q-7315');
    expect(normalizeWebQuestionCode('%ZZ')).toBe('');
  });
});
