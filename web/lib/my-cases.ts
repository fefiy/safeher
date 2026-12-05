// Server only. Reads a survivor's own cases with the service-role client, always filtered
// by survivor_id = the logged-in user. Uses select('*') where mobile columns may differ.
import { getServices } from '@/lib/services';
import { createAdminClient } from '@/lib/supabase/server';
import type { NeedOption, ConsentField } from '@/lib/referral';
import type { Language, Priority, PublicService, ReferralStatus, UserRole } from '@/lib/types';

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : null);

export interface CaseSummary {
  id: string;
  code: string;
  createdAt: string;
  priority: Priority;
  closed: boolean;
  needs: Array<{ need: NeedOption | null; status: ReferralStatus }>;
  /** Messages from her case worker she has not read yet. */
  unread: number;
}

export interface PlanItem {
  id: string;
  need: NeedOption | null;
  status: ReferralStatus;
  priority: Priority;
  addedBy: 'survivor' | 'triage' | 'staff';
  service: Pick<PublicService, 'id' | 'name' | 'phone' | 'address' | 'lat' | 'lng'> | null;
  updatedAt: string;
}

export interface CaseDetail {
  id: string;
  code: string;
  createdAt: string;
  priority: Priority;
  healthDeadline: string | null;
  closed: boolean;
  plan: PlanItem[];
  consents: Partial<Record<NeedOption, ConsentField[]>>;
  accessRequests: Array<{ id: string; need: NeedOption; status: string; createdAt: string; org: string | null; role: UserRole | null }>;
  accessLog: Array<{ at: string; action: string; org: string | null; role: UserRole | null }>;
  events: Array<{ id: number; type: string; actor: string; at: string; data: Row }>;
  voiceNotes: Array<{ id: string; language: Language; transcript: string; transcriptEn: string | null; engine: string; seconds: number | null; createdAt: string; url: string | null }>;
}

/** Any of these errors means a website table is not migrated yet: show empty, don't crash. */
function missing(error: { code?: string } | null) {
  return error && ['42P01', '42703', 'PGRST205', 'PGRST204'].includes(error.code ?? '');
}

export async function listMyCases(userId: string): Promise<CaseSummary[]> {
  const db = createAdminClient();
  const { data, error } = await db
    .from('reports')
    .select('id, case_code, created_at, priority, status, referrals(need, status)')
    .eq('survivor_id', userId)
    .order('created_at', { ascending: false });
  if (error || !data) {
    if (!missing(error)) console.error('[my-cases] list failed', error?.code);
    return [];
  }
  const rows = data as Row[];
  // Only her own thread (referral_id null), only messages from the other side.
  const unread = new Map<string, number>();
  if (rows.length) {
    const { data: msgs, error: msgError } = await db
      .from('case_messages')
      .select('report_id')
      .in('report_id', rows.map((r) => String(r.id)))
      .is('referral_id', null)
      .is('read_at', null)
      .neq('sender_id', userId);
    if (!msgError) for (const m of (msgs ?? []) as Row[]) unread.set(String(m.report_id), (unread.get(String(m.report_id)) ?? 0) + 1);
  }
  return rows.map((r) => ({
    id: String(r.id),
    code: String(r.case_code),
    createdAt: String(r.created_at),
    priority: (r.priority ?? 'normal') as Priority,
    closed: r.status === 'closed',
    needs: ((r.referrals as Row[] | null) ?? []).map((x) => ({
      need: (x.need ?? null) as NeedOption | null,
      status: x.status as ReferralStatus,
    })),
    unread: unread.get(String(r.id)) ?? 0,
  }));
}

/** Her report id for a case code, or null if it isn't hers. */
export async function ownReportId(userId: string, code: string): Promise<{ id: string; caseCode: string; status: string } | null> {
  const { data } = await createAdminClient()
    .from('reports')
    .select('id, case_code, status')
    .eq('case_code', code.slice(0, 40))
    .eq('survivor_id', userId)
    .maybeSingle<{ id: string; case_code: string; status: string }>();
  return data ? { id: data.id, caseCode: data.case_code, status: data.status } : null;
}

export async function getMyCase(userId: string, code: string): Promise<CaseDetail | null> {
  const db = createAdminClient();
  const { data: report } = await db
    .from('reports')
    .select('id, case_code, created_at, priority, health_deadline, status')
    .eq('case_code', code.slice(0, 40))
    .eq('survivor_id', userId)
    .maybeSingle<Row>();
  if (!report) return null;
  const id = String(report.id);

  const [services, refs, cons, reqs, log, events, notes] = await Promise.all([
    getServices(),
    db.from('referrals').select('*').eq('report_id', id),
    db.from('consents').select('need, fields').eq('report_id', id).is('revoked_at', null),
    db.from('access_requests').select('id, need, status, created_at, staff_id').eq('report_id', id).order('created_at', { ascending: false }),
    db.from('access_log').select('at, action, staff_id').eq('report_id', id).order('at', { ascending: false }).limit(50),
    db.from('case_events').select('id, type, actor_kind, at, data').eq('report_id', id).order('at', { ascending: false }).limit(100),
    db.from('voice_notes').select('*').eq('report_id', id).order('created_at'),
  ]);

  // Staff are shown by organisation and role, never by personal name.
  const staffIds = Array.from(
    new Set([...((reqs.data ?? []) as Row[]), ...((log.data ?? []) as Row[])].map((r) => str(r.staff_id)).filter(Boolean) as string[]),
  );
  const staff = new Map<string, { org: string | null; role: UserRole | null }>();
  if (staffIds.length > 0) {
    const { data: people } = await db.from('profiles').select('id, role, organizations(name)').in('id', staffIds);
    for (const p of (people ?? []) as Row[]) {
      const org = p.organizations as { name?: string } | null;
      staff.set(String(p.id), { org: org?.name ?? null, role: (p.role ?? null) as UserRole | null });
    }
  }

  const byService = new Map(services.map((s) => [s.id, s]));
  const plan: PlanItem[] = ((refs.data ?? []) as Row[])
    .map((r) => {
      const s = r.service_id ? byService.get(String(r.service_id)) : undefined;
      return {
        id: String(r.id),
        need: (r.need ?? null) as NeedOption | null,
        status: r.status as ReferralStatus,
        priority: (r.priority ?? 'normal') as Priority,
        addedBy: (r.added_by ?? 'survivor') as PlanItem['addedBy'],
        service: s ? { id: s.id, name: s.name, phone: s.phone, address: s.address, lat: s.lat, lng: s.lng } : null,
        updatedAt: String(r.updated_at ?? r.created_at ?? report.created_at),
      };
    })
    .sort((a, b) => (a.status === 'suggested' ? -1 : 0) - (b.status === 'suggested' ? -1 : 0));

  const consents: CaseDetail['consents'] = {};
  for (const c of (cons.data ?? []) as Row[]) consents[c.need as NeedOption] = (c.fields as ConsentField[]) ?? [];

  // Short-lived links to her own recordings (private bucket).
  const noteRows = (notes.data ?? []) as Row[];
  const signed = new Map<string, string>();
  if (noteRows.length > 0) {
    const { data: urls } = await db.storage
      .from('voice-notes')
      .createSignedUrls(noteRows.map((n) => String(n.storage_path)), 600);
    for (const u of urls ?? []) if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl);
  }

  return {
    id,
    code: String(report.case_code),
    createdAt: String(report.created_at),
    priority: (report.priority ?? 'normal') as Priority,
    healthDeadline: str(report.health_deadline),
    closed: report.status === 'closed',
    plan,
    consents,
    accessRequests: ((reqs.data ?? []) as Row[]).map((r) => ({
      id: String(r.id),
      need: r.need as NeedOption,
      status: String(r.status),
      createdAt: String(r.created_at),
      ...(staff.get(String(r.staff_id)) ?? { org: null, role: null }),
    })),
    accessLog: ((log.data ?? []) as Row[]).map((r) => ({
      at: String(r.at),
      action: String(r.action),
      ...(staff.get(String(r.staff_id)) ?? { org: null, role: null }),
    })),
    events: ((events.data ?? []) as Row[]).map((e) => ({
      id: Number(e.id),
      type: String(e.type),
      actor: String(e.actor_kind),
      at: String(e.at),
      data: (e.data ?? {}) as Row,
    })),
    voiceNotes: noteRows.map((n) => ({
      id: String(n.id),
      language: n.language as Language,
      transcript: String(n.transcript ?? ''),
      transcriptEn: str(n.transcript_en),
      engine: String(n.translation_engine ?? 'none'),
      seconds: typeof n.duration_seconds === 'number' ? n.duration_seconds : null,
      createdAt: String(n.created_at),
      url: signed.get(String(n.storage_path)) ?? null,
    })),
  };
}
