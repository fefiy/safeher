// Server only. Staff portal data. Reads that return story fields go through the
// get_case_for_staff RPC with the staff member's own session (consent filter + access log);
// list views use the service key but apply the same rules as the RLS policies and only
// return reference fields (code, priority, deadlines, need, status) — never story text.
import { getSession, type SessionInfo } from '@/lib/auth';
import { staffMfaRequired } from '@/lib/mfa';
import { NEED_SERVICE_TYPES, type ConsentField, type NeedOption } from '@/lib/referral';
import { getServices } from '@/lib/services';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import type { Language, Priority, Profile, PublicService, ReferralStatus, UserRole } from '@/lib/types';

type Row = Record<string, unknown>;
const PRIORITY_RANK: Record<Priority, number> = { critical: 0, high: 1, normal: 2 };
export const FINISHED_STATUSES = ['closed', 'declined', 'completed'];

export interface Staff {
  userId: string;
  profile: Profile;
}

export async function getStaff(): Promise<Staff | null> {
  const session: SessionInfo | null = await getSession();
  const p = session?.profile;
  if (!session || !p || p.role === 'survivor') return null;
  // Server actions check this too, not only the page guard: no email code, no access.
  if (staffMfaRequired() && !session.twoStep) return null;
  return { userId: session.userId, profile: p };
}

/** Roles that see whole cases (not only their own organisation's referrals): case admins. */
export function seesWholeCases(role: UserRole) {
  return role === 'case_manager' || role === 'sysadmin';
}

async function orgServiceIds(orgId: string | null): Promise<string[]> {
  if (!orgId) return [];
  const { data } = await createAdminClient().from('services').select('id').eq('org_id', orgId);
  return (data ?? []).map((s) => String(s.id));
}

// ---------------------------------------------------------------------------
// Permissions (mirror can_staff_see_report / provider_needs_for_report)
// ---------------------------------------------------------------------------
export interface ReportRef {
  id: string;
  case_code: string;
  consent: string | null;
  case_manager_id: string | null;
  created_by: string | null;
  survivor_id: string | null;
  status: string | null;
}

export async function findReport(code: string): Promise<ReportRef | null> {
  const { data } = await createAdminClient()
    .from('reports')
    .select('id, case_code, consent, case_manager_id, created_by, survivor_id, status')
    .eq('case_code', code.trim().toUpperCase().slice(0, 40))
    .maybeSingle<ReportRef>();
  return data ?? null;
}

export function hasFullAccess(staff: Staff, r: ReportRef): boolean {
  const role = staff.profile.role;
  if (role === 'sysadmin') return true;
  if (role === 'case_manager') return r.consent === 'want_help' && (!r.case_manager_id || r.case_manager_id === staff.userId);
  if (role === 'frontline') return r.created_by === staff.userId;
  return false;
}

/** Referral ids of this case that belong to the staff member's organisation. */
export async function orgReferralIds(staff: Staff, reportId: string): Promise<string[]> {
  const ids = await orgServiceIds(staff.profile.org_id);
  if (ids.length === 0) return [];
  const { data } = await createAdminClient()
    .from('referrals')
    .select('id')
    .eq('report_id', reportId)
    .in('service_id', ids)
    .neq('status', 'suggested');
  return (data ?? []).map((r) => String(r.id));
}

// ---------------------------------------------------------------------------
// Inbox
// ---------------------------------------------------------------------------
export interface InboxItem {
  key: string;
  code: string;
  priority: Priority;
  healthDeadline: string | null;
  createdAt: string;
  dueAt: string | null;
  overdue: boolean;
  escalated: boolean;
  needs: Array<{ need: NeedOption | null; status: ReferralStatus }>;
  /** For organisation staff: the referral to them. */
  referralStatus: ReferralStatus | null;
  assignedToMe: boolean;
  unassigned: boolean;
  closed: boolean;
  /** Survivor-thread messages to case admins that nobody has read yet. */
  unread: number;
}

/** Unread survivor messages per case (case admins only; read with the service key). */
async function unreadByReport(reportIds: string[], userId: string): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (reportIds.length === 0) return out;
  const { data, error } = await createAdminClient()
    .from('case_messages')
    .select('report_id')
    .in('report_id', reportIds)
    .is('referral_id', null)
    .is('read_at', null)
    .neq('sender_id', userId);
  if (error) return out;
  for (const r of (data ?? []) as Row[]) out.set(String(r.report_id), (out.get(String(r.report_id)) ?? 0) + 1);
  return out;
}

export async function getInbox(staff: Staff): Promise<InboxItem[]> {
  const db = createAdminClient();
  const now = Date.now();
  const role = staff.profile.role;
  const items: InboxItem[] = [];

  if (seesWholeCases(role)) {
    let q = db
      .from('reports')
      .select('id, case_code, priority, health_deadline, created_at, status, case_manager_id, referrals(need, status, due_at, escalated)')
      .order('created_at', { ascending: false })
      .limit(200);
    if (role === 'case_manager') q = q.eq('consent', 'want_help').or(`case_manager_id.is.null,case_manager_id.eq.${staff.userId}`);
    if (role === 'sysadmin') q = q.eq('consent', 'want_help');
    const { data } = await q;
    for (const r of (data ?? []) as Row[]) {
      const refs = ((r.referrals as Row[]) ?? []).map((x) => ({
        need: (x.need ?? null) as NeedOption | null,
        status: x.status as ReferralStatus,
        dueAt: (x.due_at as string | null) ?? null,
        escalated: x.escalated === true,
      }));
      const active = refs.filter((x) => !FINISHED_STATUSES.includes(x.status) && x.status !== 'paused');
      const due = active.map((x) => x.dueAt).filter(Boolean).sort()[0] ?? null;
      items.push({
        key: String(r.id),
        code: String(r.case_code),
        priority: (r.priority ?? 'normal') as Priority,
        healthDeadline: (r.health_deadline as string | null) ?? null,
        createdAt: String(r.created_at),
        dueAt: due,
        overdue: active.some((x) => x.status === 'sent' && x.dueAt && new Date(x.dueAt).getTime() < now),
        escalated: refs.some((x) => x.escalated),
        needs: refs.map(({ need, status }) => ({ need, status })),
        referralStatus: null,
        assignedToMe: r.case_manager_id === staff.userId,
        unassigned: !r.case_manager_id,
        closed: r.status === 'closed',
        unread: 0,
      });
    }
    const unread = await unreadByReport(items.map((i) => i.key), staff.userId);
    for (const i of items) i.unread = unread.get(i.key) ?? 0;
  } else if (role === 'provider' || role === 'org_admin') {
    const ids = await orgServiceIds(staff.profile.org_id);
    if (ids.length === 0) return [];
    const { data } = await db
      .from('referrals')
      .select('id, need, status, due_at, escalated, priority, reports(case_code, priority, health_deadline, created_at, status)')
      .in('service_id', ids)
      .neq('status', 'suggested')
      .order('created_at', { ascending: false })
      .limit(200);
    for (const x of (data ?? []) as Row[]) {
      const r = (x.reports ?? {}) as Row;
      const status = x.status as ReferralStatus;
      const dueAt = (x.due_at as string | null) ?? null;
      items.push({
        key: String(x.id),
        code: String(r.case_code ?? ''),
        priority: (x.priority ?? r.priority ?? 'normal') as Priority,
        healthDeadline: (r.health_deadline as string | null) ?? null,
        createdAt: String(r.created_at ?? ''),
        dueAt,
        overdue: (status === 'sent' || status === 'accepted') && !!dueAt && new Date(dueAt).getTime() < now,
        escalated: x.escalated === true,
        needs: [{ need: (x.need ?? null) as NeedOption | null, status }],
        referralStatus: status,
        assignedToMe: false,
        unassigned: false,
        closed: r.status === 'closed',
        unread: 0,
      });
    }
  }

  const done = (i: InboxItem) => i.closed || (i.referralStatus ? FINISHED_STATUSES.includes(i.referralStatus) : false);
  return items.sort((a, b) => {
    if (done(a) !== done(b)) return done(a) ? 1 : -1;
    const p = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (p !== 0) return p;
    const da = a.dueAt ? new Date(a.dueAt).getTime() : Infinity;
    const dbb = b.dueAt ? new Date(b.dueAt).getTime() : Infinity;
    return da - dbb;
  });
}

// ---------------------------------------------------------------------------
// One case, as this staff member is allowed to see it
// ---------------------------------------------------------------------------
export interface StaffCase {
  id: string;
  code: string;
  priority: Priority;
  healthDeadline: string | null;
  inDanger: boolean;
  isMinor: boolean;
  closed: boolean;
  source: string;
  createdAt: string;
  fullAccess: boolean;
  fields: ConsentField[];
  abuseTypes: string[] | null;
  occurredAt: string | null;
  occurredUnknown: boolean | null;
  injured: string | null;
  description: string | null;
  fullName: string | null;
  linked: boolean;
  assignedToMe: boolean;
  unassigned: boolean;
  plan: Array<{
    id: string;
    need: NeedOption | null;
    status: ReferralStatus;
    priority: Priority;
    dueAt: string | null;
    escalated: boolean;
    addedBy: string;
    service: PublicService | null;
    mine: boolean;
    urgent: boolean;
    /** Organisation of the staff member who asked for this (onward referrals). */
    requestedBy: string | null;
    /** Organisation that runs the chosen service. */
    orgName: string | null;
    acknowledged: boolean;
    /** The organisation's reason for an onward referral (whole-case staff only). */
    note: string | null;
  }>;
  /** Case admins: live consent per need (fields she agreed to share). */
  consents: Partial<Record<NeedOption, ConsentField[]>>;
  notes: Array<{ id: string; body: string; at: string; author: string | null }>;
  events: Array<{ id: number; type: string; actor: string; at: string; data: Row }>;
  voiceNotes: Array<{ id: string; language: Language; transcript: string; transcriptEn: string | null; engine: string; createdAt: string; url: string | null }>;
}

export async function getStaffCase(staff: Staff, code: string): Promise<StaffCase | null> {
  // The RPC checks access, filters by consent and writes the access log.
  const supabase = await createClient();
  const { data: c, error } = await supabase.rpc('get_case_for_staff', { p_case_code: code.trim().toUpperCase().slice(0, 40) });
  if (error || !c) return null;
  const v = c as Row;
  const reportId = String(v.id);
  const db = createAdminClient();
  const fields = ((v.fields as string[]) ?? []) as ConsentField[];

  const [services, refsRes, notesRes, eventsRes, reportRes, mineIds] = await Promise.all([
    getServices(),
    db.from('referrals').select('*').eq('report_id', reportId),
    staff.profile.org_id
      ? db.from('case_notes').select('id, body, created_at, staff_id, profiles(full_name)').eq('report_id', reportId).eq('org_id', staff.profile.org_id).order('created_at', { ascending: false })
      : Promise.resolve({ data: [] as Row[] }),
    db.from('case_events').select('id, type, actor_kind, at, data').eq('report_id', reportId).order('at', { ascending: false }).limit(100),
    db.from('reports').select('survivor_id, case_manager_id').eq('id', reportId).maybeSingle<Row>(),
    orgReferralIds(staff, reportId),
  ]);

  const byId = new Map(services.map((s) => [s.id, s]));
  const full = v.full_access === true;
  const mine = new Set(mineIds);
  const refRows = (refsRes.data ?? []) as Row[];

  // Organisation names: of each chosen service, and of whoever asked for an onward referral.
  const orgIds = new Set<string>();
  for (const s of services) if (s.orgId) orgIds.add(s.orgId);
  const creatorIds = [...new Set(refRows.filter((r) => r.added_by === 'provider').map((r) => String(r.created_by ?? '')).filter(Boolean))];
  const [orgsRes, creatorsRes, consentRes] = await Promise.all([
    db.from('organizations').select('id, name'),
    creatorIds.length ? db.from('profiles').select('id, organizations(name)').in('id', creatorIds) : Promise.resolve({ data: [] as Row[] }),
    full ? db.from('consents').select('need, fields').eq('report_id', reportId).is('revoked_at', null) : Promise.resolve({ data: [] as Row[] }),
  ]);
  const orgName = new Map(((orgsRes.data ?? []) as Row[]).map((o) => [String(o.id), String(o.name)]));
  const creatorOrg = new Map(
    ((creatorsRes.data ?? []) as Row[]).map((p) => [String(p.id), ((p.organizations as Row | null)?.name as string | undefined) ?? null]),
  );
  const acknowledged = new Set(
    ((eventsRes.data ?? []) as Row[]).filter((e) => e.type === 'onward_acknowledged').map((e) => String((e.data as Row | null)?.referral ?? '')),
  );
  const consents: StaffCase['consents'] = {};
  for (const c of (consentRes.data ?? []) as Row[]) consents[c.need as NeedOption] = (c.fields as ConsentField[]) ?? [];

  const plan = refRows
    // Organisation staff see only their own referrals; whole-case roles see the plan.
    .filter((r) => full || mine.has(String(r.id)))
    .map((r) => ({
      id: String(r.id),
      need: (r.need ?? null) as NeedOption | null,
      status: r.status as ReferralStatus,
      priority: (r.priority ?? 'normal') as Priority,
      dueAt: (r.due_at as string | null) ?? null,
      escalated: r.escalated === true,
      addedBy: String(r.added_by ?? 'survivor'),
      service: r.service_id ? byId.get(String(r.service_id)) ?? null : null,
      mine: mine.has(String(r.id)),
      urgent: r.urgent === true,
      requestedBy: r.added_by === 'provider' ? (creatorOrg.get(String(r.created_by ?? '')) ?? null) : null,
      orgName: (() => {
        const svc = r.service_id ? byId.get(String(r.service_id)) : undefined;
        return svc?.orgId ? (orgName.get(svc.orgId) ?? null) : null;
      })(),
      acknowledged: acknowledged.has(String(r.id)),
      note: full && r.added_by === 'provider' ? ((r.note as string | null | undefined) ?? null) : null,
    }));

  let voiceNotes: StaffCase['voiceNotes'] = [];
  if (full || fields.includes('description')) {
    const { data: notes } = await db.from('voice_notes').select('*').eq('report_id', reportId).order('created_at');
    const rows = (notes ?? []) as Row[];
    const signed = new Map<string, string>();
    if (rows.length) {
      const { data: urls } = await db.storage.from('voice-notes').createSignedUrls(rows.map((n) => String(n.storage_path)), 600);
      for (const u of urls ?? []) if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl);
    }
    voiceNotes = rows.map((n) => ({
      id: String(n.id),
      language: n.language as Language,
      transcript: String(n.transcript ?? ''),
      transcriptEn: (n.transcript_en as string | null) ?? null,
      engine: String(n.translation_engine ?? 'none'),
      createdAt: String(n.created_at),
      url: signed.get(String(n.storage_path)) ?? null,
    }));
  }

  const report = reportRes.data ?? {};
  return {
    id: reportId,
    code: String(v.case_code),
    priority: (v.priority ?? 'normal') as Priority,
    healthDeadline: (v.health_deadline as string | null) ?? null,
    inDanger: v.in_danger === true,
    isMinor: v.is_minor === true,
    closed: v.status === 'closed',
    source: String(v.source ?? 'self'),
    createdAt: String(v.created_at),
    fullAccess: full,
    fields,
    abuseTypes: (v.abuse_types as string[] | undefined) ?? (v.abuse_type ? [String(v.abuse_type)] : null),
    occurredAt: (v.occurred_at as string | null | undefined) ?? null,
    occurredUnknown: (v.occurred_unknown as boolean | undefined) ?? null,
    injured: (v.injured as string | null | undefined) ?? null,
    description: (v.description as string | null | undefined) ?? null,
    fullName: (v.full_name as string | null | undefined) ?? null,
    consents,
    linked: !!report.survivor_id,
    assignedToMe: report.case_manager_id === staff.userId,
    unassigned: !report.case_manager_id,
    plan,
    notes: ((notesRes.data ?? []) as Row[]).map((n) => ({
      id: String(n.id),
      body: String(n.body),
      at: String(n.created_at),
      author: ((n.profiles as Row | null)?.full_name as string | undefined) ?? null,
    })),
    events: ((eventsRes.data ?? []) as Row[]).map((e) => ({
      id: Number(e.id),
      type: String(e.type),
      actor: String(e.actor_kind),
      at: String(e.at),
      data: (e.data ?? {}) as Row,
    })),
    voiceNotes,
  };
}

// ---------------------------------------------------------------------------
// Where a case admin may send each need
// ---------------------------------------------------------------------------
export interface ReferralOption {
  id: string;
  name: string;
  orgName: string | null;
  open24h: boolean;
}

/**
 * Services a case admin may pick for each need: approved and active (getServices already
 * hides unapproved services and unverified organisations), of an organisation whose needs
 * include this need. Old mobile rows with no organisation count by their category.
 * 24-hour services come first when the case is critical.
 */
export async function referralOptions(critical: boolean): Promise<Record<NeedOption, ReferralOption[]>> {
  const [services, orgs] = await Promise.all([
    getServices(),
    createAdminClient().from('organizations').select('id, name, needs, status'),
  ]);
  const byOrg = new Map(((orgs.data ?? []) as Row[]).map((o) => [String(o.id), o]));
  const out = {} as Record<NeedOption, ReferralOption[]>;
  for (const need of Object.keys(NEED_SERVICE_TYPES) as NeedOption[]) {
    out[need] = services
      .filter((s) => {
        const org = s.orgId ? byOrg.get(s.orgId) : undefined;
        if (org) return org.status === 'verified' && Array.isArray(org.needs) && (org.needs as string[]).includes(need);
        return NEED_SERVICE_TYPES[need].includes(s.category);
      })
      .sort((a, b) => (critical && a.open24h !== b.open24h ? (a.open24h ? -1 : 1) : a.name.localeCompare(b.name)))
      .map((s) => ({
        id: s.id,
        name: s.name,
        orgName: s.orgId ? (((byOrg.get(s.orgId)?.name as string | undefined) ?? null)) : null,
        open24h: s.open24h,
      }));
  }
  return out;
}
