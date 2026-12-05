// Team C: what organisation staff can do (app/org/actions.ts), with the database mocked.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb, filter, type Query, type Responder } from './fake-db';

const REF_ID = '11111111-1111-4111-8111-111111111111';
const REPORT_ID = '22222222-2222-4222-8222-222222222222';
const OWN_SERVICE = '33333333-3333-4333-8333-333333333333';
const POLICE_SERVICE = '44444444-4444-4444-8444-444444444444';
const OTHER_SERVICE = '55555555-5555-4555-8555-555555555555';

const state = vi.hoisted(() => ({
  staff: null as null | { userId: string; profile: { role: string; org_id: string | null } },
  referral: null as null | Record<string, unknown>,
  responder: (() => ({})) as (q: unknown) => unknown,
  queries: [] as unknown[],
  messages: [] as Array<[string, string | null, string]>,
}));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/messages', () => ({
  sendMessage: vi.fn(async (reportId: string, referralId: string | null, body: string) => {
    state.messages.push([reportId, referralId, body]);
    return { ok: true };
  }),
}));
vi.mock('@/lib/org', () => ({
  getOrgStaff: vi.fn(async () => state.staff),
  ownReferral: vi.fn(async () => state.referral),
  onwardOptions: vi.fn(async () => ({
    health: [],
    psychosocial: [],
    legal: [],
    police: [{ id: POLICE_SERVICE, name: 'Police unit', orgName: 'Police', open24h: true }],
    shelter: [],
    livelihood: [],
  })),
}));
vi.mock('@/lib/supabase/server', () => ({
  createAdminClient: () => {
    const { db, queries } = fakeDb(state.responder as Responder);
    // Keep every query of the test in one list.
    const from = db.from;
    return {
      from: (t: string) => {
        const b = from(t);
        state.queries.push(queries[queries.length - 1]);
        return b;
      },
    };
  },
}));

const { setOrgReferralStatus, referOnward, proposeService, editService } = await import('@/app/org/actions');

const healthStaff = { userId: 'staff-health', profile: { role: 'provider', org_id: 'org-gandhi' } };
const sentReferral = {
  id: REF_ID,
  reportId: REPORT_ID,
  code: 'SS-4821-KQ',
  need: 'health',
  status: 'sent',
  priority: 'critical',
  urgent: false,
  serviceId: OWN_SERVICE,
};

const queries = () => state.queries as Query[];
const inserts = (table: string) => queries().filter((q) => q.table === table && q.op === 'insert');
const updates = (table: string) => queries().filter((q) => q.table === table && q.op === 'update');

beforeEach(() => {
  state.staff = healthStaff;
  state.referral = { ...sentReferral };
  state.queries = [];
  state.messages = [];
  // Default: every write works; the update returns the row it changed.
  state.responder = (q: unknown) => {
    const query = q as Query;
    if (query.table === 'reports') return { data: { case_code: 'SS-4821-KQ', case_manager_id: 'case-admin-1' } };
    if (query.op === 'update') return { data: [{ id: REF_ID }] };
    return { data: [] };
  };
});

describe('C2 · referral status', () => {
  it('refuses anyone who is not organisation staff', async () => {
    state.staff = null;
    expect(await setOrgReferralStatus(REF_ID, 'accepted')).toEqual({ ok: false, error: 'auth' });
    expect(updates('referrals')).toHaveLength(0);
  });

  it("refuses another organisation's referral", async () => {
    state.referral = null;
    expect(await setOrgReferralStatus(REF_ID, 'accepted')).toEqual({ ok: false, error: 'forbidden' });
    expect(updates('referrals')).toHaveLength(0);
  });

  it('accepts a sent referral, only from the status it saw, and logs an event without text', async () => {
    expect(await setOrgReferralStatus(REF_ID, 'accepted')).toEqual({ ok: true });
    const [u] = updates('referrals');
    expect(u.payload).toEqual({ status: 'accepted' });
    expect(filter(u, 'eq', 'status')).toBe('sent');
    const [ev] = inserts('case_events');
    expect(ev.payload).toMatchObject({ type: 'referral_status', data: { need: 'health', status: 'accepted' } });
    expect(JSON.stringify(ev.payload)).not.toMatch(/story|description|body/);
  });

  it('follows sent → accepted → contacted → completed and refuses skipping back', async () => {
    state.referral = { ...sentReferral, status: 'accepted' };
    expect((await setOrgReferralStatus(REF_ID, 'contacted')).ok).toBe(true);
    state.referral = { ...sentReferral, status: 'contacted' };
    expect((await setOrgReferralStatus(REF_ID, 'completed')).ok).toBe(true);
    state.referral = { ...sentReferral, status: 'completed' };
    expect(await setOrgReferralStatus(REF_ID, 'accepted')).toEqual({ ok: false, error: 'invalid' });
    state.referral = { ...sentReferral, status: 'sent' };
    expect(await setOrgReferralStatus(REF_ID, 'completed')).toEqual({ ok: false, error: 'invalid' });
  });

  it('needs a reason to decline, and sends it to the case admin thread only', async () => {
    expect(await setOrgReferralStatus(REF_ID, 'declined', '  ')).toEqual({ ok: false, error: 'reason' });
    expect(updates('referrals')).toHaveLength(0);

    expect(await setOrgReferralStatus(REF_ID, 'declined', 'No bed free tonight')).toEqual({ ok: true });
    expect(state.messages).toEqual([[REPORT_ID, REF_ID, 'No bed free tonight']]);
    // Never in the survivor thread (referral id null) and never in the event.
    expect(state.messages.some(([, ref]) => ref === null)).toBe(false);
    expect(JSON.stringify(inserts('case_events')[0].payload)).not.toContain('No bed');
  });

  it('reports a clash when someone else changed the status first', async () => {
    state.responder = (q: unknown) => ((q as Query).op === 'update' ? { data: [] } : { data: [] });
    expect(await setOrgReferralStatus(REF_ID, 'accepted')).toEqual({ ok: false, error: 'invalid' });
    expect(inserts('case_events')).toHaveLength(0);
  });
});

describe('C4 · onward referral', () => {
  const onward = { need: 'police' as const, serviceId: POLICE_SERVICE, reason: 'She fears he will come back tonight', urgent: false };

  it('a normal request waits for the case admin (suggested) and notifies them', async () => {
    expect(await referOnward(REF_ID, onward)).toEqual({ ok: true });
    const [ins] = inserts('referrals');
    expect(ins.payload).toMatchObject({
      report_id: REPORT_ID,
      service_id: POLICE_SERVICE,
      need: 'police',
      status: 'suggested',
      urgent: false,
      added_by: 'provider',
      forwarded_from: REF_ID,
      created_by: 'staff-health',
      note: onward.reason,
    });
    const [n] = inserts('notifications');
    expect(n.payload).toEqual([{ recipient_id: 'case-admin-1', type: 'onward_requested', report_id: REPORT_ID, case_code: 'SS-4821-KQ', urgent: false }]);
    expect(inserts('case_events')[0].payload).toMatchObject({ type: 'onward_requested', data: { need: 'police' } });
  });

  it('an urgent one is sent at once, critical, with a red notification for the case admin', async () => {
    expect(await referOnward(REF_ID, { ...onward, urgent: true })).toEqual({ ok: true });
    const [ins] = inserts('referrals');
    expect(ins.payload).toMatchObject({ status: 'sent', urgent: true, priority: 'critical', added_by: 'provider' });
    expect((ins.payload as { due_at: string }).due_at).toBeTruthy();
    expect((inserts('notifications')[0].payload as Array<{ urgent: boolean }>)[0].urgent).toBe(true);
    expect(inserts('case_events')[0].payload).toMatchObject({ type: 'urgent_onward' });
  });

  it('notifications and events never carry the reason text', async () => {
    await referOnward(REF_ID, { ...onward, urgent: true });
    const leaked = [...inserts('notifications'), ...inserts('case_events')].some((q) => JSON.stringify(q.payload).includes('fears'));
    expect(leaked).toBe(false);
    // The reason goes to the case admin in this referral's own thread.
    expect(state.messages).toEqual([[REPORT_ID, REF_ID, onward.reason]]);
  });

  it('refuses a service that is not a verified option for that need', async () => {
    expect(await referOnward(REF_ID, { ...onward, serviceId: OTHER_SERVICE })).toEqual({ ok: false, error: 'invalid' });
    expect(inserts('referrals')).toHaveLength(0);
  });

  it('needs a reason', async () => {
    expect(await referOnward(REF_ID, { ...onward, reason: 'x' })).toEqual({ ok: false, error: 'reason' });
  });

  it('refuses a finished referral and other organisations', async () => {
    state.referral = { ...sentReferral, status: 'completed' };
    expect(await referOnward(REF_ID, onward)).toEqual({ ok: false, error: 'invalid' });
    state.referral = null;
    expect(await referOnward(REF_ID, onward)).toEqual({ ok: false, error: 'forbidden' });
  });

  it('notifies every case admin when nobody has taken the case yet', async () => {
    state.responder = (q: unknown) => {
      const query = q as Query;
      if (query.table === 'reports') return { data: { case_code: 'SS-4821-KQ', case_manager_id: null } };
      if (query.table === 'profiles') return { data: [{ id: 'ca-1' }, { id: 'ca-2' }] };
      return { data: [] };
    };
    await referOnward(REF_ID, onward);
    const rows = inserts('notifications')[0].payload as Array<{ recipient_id: string }>;
    expect(rows.map((r) => r.recipient_id)).toEqual(['ca-1', 'ca-2']);
  });

  it('still works on a database without the step-5 note column', async () => {
    let first = true;
    state.responder = (q: unknown) => {
      const query = q as Query;
      if (query.table === 'reports') return { data: { case_code: 'SS-4821-KQ', case_manager_id: 'case-admin-1' } };
      if (query.table === 'referrals' && query.op === 'insert' && first) {
        first = false;
        return { error: { code: 'PGRST204', message: "Could not find the 'note' column" } };
      }
      return { data: [] };
    };
    expect(await referOnward(REF_ID, onward)).toEqual({ ok: true });
    const tries = inserts('referrals');
    expect(tries).toHaveLength(2);
    expect(tries[1].payload).not.toHaveProperty('note');
  });
});

describe('C5 · propose a service', () => {
  const service = {
    name: 'Night clinic',
    category: 'health' as const,
    description: '',
    address: 'Arada, Addis Ababa',
    phone: '+251 11 000 0000',
    hours: '',
    open24h: true,
    lat: null,
    lng: null,
  };

  it('inserts it for my organisation as proposed and hidden', async () => {
    expect(await proposeService(service)).toEqual({ ok: true });
    expect(inserts('services')[0].payload).toMatchObject({
      name: 'Night clinic',
      org_id: 'org-gandhi',
      review_status: 'proposed',
      active: false,
      proposed_by: 'staff-health',
      open_24h: true,
    });
  });

  it('refuses a bad form (phone with letters, half a location)', async () => {
    expect(await proposeService({ ...service, phone: 'call me' })).toEqual({ ok: false, error: 'invalid' });
    expect(await proposeService({ ...service, lat: 9.01, lng: 120 })).toEqual({ ok: false, error: 'invalid' });
    expect(inserts('services')).toHaveLength(0);
  });

  it('an edit goes back to review and is limited to my organisation', async () => {
    const id = '66666666-6666-4666-8666-666666666666';
    expect(await editService(id, service)).toEqual({ ok: true });
    const [u] = updates('services');
    expect(u.payload).toMatchObject({ review_status: 'proposed', active: false });
    expect(filter(u, 'eq', 'org_id')).toBe('org-gandhi');
    // No location given: the old one is kept.
    expect(u.payload).not.toHaveProperty('lat');
  });

  it("reports forbidden when the service is not my organisation's", async () => {
    state.responder = (q: unknown) => ((q as Query).op === 'update' ? { data: [] } : { data: [] });
    expect(await editService('66666666-6666-4666-8666-666666666666', service)).toEqual({ ok: false, error: 'forbidden' });
  });
});
