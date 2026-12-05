import 'server-only';
import { createAdminClient } from '@/lib/supabase/server';
import { NEEDS, type Need, type Organisation, type OrgStatus, type ReviewStatus, type ServiceType } from '@/lib/types';

// Read helpers for the admin pages. Call them only after requireStaff() has passed:
// they use the service-role client.

type Row = Record<string, unknown>;

const str = (v: unknown) => (typeof v === 'string' && v ? v : null);

export function toOrganisation(row: Row): Organisation {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    type: str(row.type),
    region: String(row.region ?? ''),
    status: (str(row.status) as OrgStatus | null) ?? 'pending',
    needs: Array.isArray(row.needs) ? (row.needs as Need[]) : [],
    phone: str(row.phone),
    email: str(row.email),
    verifiedBy: str(row.verified_by),
    verifiedAt: str(row.verified_at),
    createdAt: String(row.created_at ?? ''),
  };
}

export interface OrgListItem extends Organisation {
  staffCount: number;
  serviceCount: number;
}

export interface OrgFilters {
  status?: string;
  need?: string;
  q?: string;
}

/** Organisations with staff and service counts, filtered. */
export async function listOrganisations(f: OrgFilters): Promise<OrgListItem[]> {
  const db = createAdminClient();
  let query = db.from('organizations').select('*').order('name');
  if (f.status && ['pending', 'verified', 'suspended'].includes(f.status)) query = query.eq('status', f.status);
  if (f.need && (NEEDS as string[]).includes(f.need)) query = query.contains('needs', [f.need]);
  if (f.q?.trim()) query = query.ilike('name', `%${f.q.trim().replace(/[%_,()]/g, ' ')}%`);

  const [orgs, staff, services] = await Promise.all([
    query,
    db.from('profiles').select('org_id').eq('role', 'provider').not('org_id', 'is', null),
    db.from('services').select('org_id').not('org_id', 'is', null),
  ]);
  const count = (rows: Row[] | null) => {
    const m = new Map<string, number>();
    for (const r of rows ?? []) m.set(String(r.org_id), (m.get(String(r.org_id)) ?? 0) + 1);
    return m;
  };
  const staffBy = count(staff.data as Row[] | null);
  const servicesBy = count(services.data as Row[] | null);
  return ((orgs.data ?? []) as Row[]).map((r) => {
    const o = toOrganisation(r);
    return { ...o, staffCount: staffBy.get(o.id) ?? 0, serviceCount: servicesBy.get(o.id) ?? 0 };
  });
}

export async function getOrganisation(id: string): Promise<Organisation | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await createAdminClient().from('organizations').select('*').eq('id', id).maybeSingle();
  return data ? toOrganisation(data as Row) : null;
}

export interface OrgService {
  id: string;
  name: string;
  category: ServiceType;
  active: boolean;
  reviewStatus: ReviewStatus;
}

export async function listOrgServices(orgId: string): Promise<OrgService[]> {
  const { data } = await createAdminClient().from('services').select('*').eq('org_id', orgId).order('name');
  return ((data ?? []) as Row[]).map((s) => ({
    id: String(s.id),
    name: String(s.name ?? ''),
    category: s.category as ServiceType,
    active: s.active === true,
    reviewStatus: (str(s.review_status) as ReviewStatus | null) ?? 'approved',
  }));
}

export interface StaffMember {
  id: string;
  fullName: string;
  email: string | null;
  serviceType: ServiceType | null;
  createdAt: string;
}

/** Staff of one organisation, with their login emails (from Supabase Auth). */
export async function listOrgStaff(orgId: string): Promise<StaffMember[]> {
  const db = createAdminClient();
  const { data } = await db
    .from('profiles')
    .select('id, full_name, service_type, created_at')
    .eq('org_id', orgId)
    .eq('role', 'provider')
    .order('full_name');
  const rows = (data ?? []) as Row[];
  const emails = await Promise.all(
    rows.map(async (r) => (await db.auth.admin.getUserById(String(r.id))).data.user?.email ?? null),
  );
  return rows.map((r, i) => ({
    id: String(r.id),
    fullName: String(r.full_name ?? ''),
    email: emails[i],
    serviceType: (str(r.service_type) as ServiceType | null) ?? null,
    createdAt: String(r.created_at ?? ''),
  }));
}

export interface ProposedService {
  id: string;
  name: string;
  category: ServiceType;
  description: string | null;
  address: string | null;
  phone: string | null;
  hours: string | null;
  open24h: boolean;
  languages: string[];
  orgName: string | null;
  proposerName: string | null;
  createdAt: string | null;
}

export async function listProposedServices(): Promise<ProposedService[]> {
  const db = createAdminClient();
  const { data } = await db
    .from('services')
    .select('*, organizations(name)')
    .eq('review_status', 'proposed')
    .order('created_at');
  const rows = (data ?? []) as Row[];
  const proposerIds = [...new Set(rows.map((r) => str(r.proposed_by)).filter((x): x is string => !!x))];
  const names = new Map<string, string>();
  if (proposerIds.length) {
    const { data: people } = await db.from('profiles').select('id, full_name').in('id', proposerIds);
    for (const p of (people ?? []) as Row[]) names.set(String(p.id), String(p.full_name ?? ''));
  }
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name ?? ''),
    category: r.category as ServiceType,
    description: str(r.description),
    address: str(r.address),
    phone: str(r.phone),
    hours: str(r.hours),
    open24h: r.open_24h === true,
    languages: Array.isArray(r.languages) ? (r.languages as string[]) : [],
    orgName: str((r.organizations as Row | null)?.name),
    proposerName: str(r.proposed_by) ? (names.get(String(r.proposed_by)) ?? null) : null,
    createdAt: str(r.created_at),
  }));
}

/** Short lists for the admin dashboard. */
export async function adminDashboardLists() {
  const db = createAdminClient();
  const [pending, verified, proposed] = await Promise.all([
    db.from('organizations').select('*').eq('status', 'pending').order('created_at', { ascending: false }).limit(6),
    db.from('organizations').select('*').eq('status', 'verified').order('verified_at', { ascending: false, nullsFirst: false }).limit(6),
    db.from('services').select('id, name, category, created_at, organizations(name)').eq('review_status', 'proposed').order('created_at').limit(6),
  ]);
  return {
    pending: ((pending.data ?? []) as Row[]).map(toOrganisation),
    verified: ((verified.data ?? []) as Row[]).map(toOrganisation),
    proposed: ((proposed.data ?? []) as Row[]).map((r) => ({
      id: String(r.id),
      name: String(r.name ?? ''),
      category: String(r.category ?? ''),
      orgName: str((r.organizations as Row | null)?.name),
    })),
  };
}

/** Numbers only, for the admin overview. */
export async function adminCounts() {
  const db = createAdminClient();
  const head = { count: 'exact' as const, head: true };
  const [pending, verified, suspended, proposed, staff] = await Promise.all([
    db.from('organizations').select('id', head).eq('status', 'pending'),
    db.from('organizations').select('id', head).eq('status', 'verified'),
    db.from('organizations').select('id', head).eq('status', 'suspended'),
    db.from('services').select('id', head).eq('review_status', 'proposed'),
    db.from('profiles').select('id', head).eq('role', 'provider').not('org_id', 'is', null),
  ]);
  return {
    pendingOrgs: pending.count ?? 0,
    verifiedOrgs: verified.count ?? 0,
    suspendedOrgs: suspended.count ?? 0,
    proposedServices: proposed.count ?? 0,
    orgStaff: staff.count ?? 0,
  };
}
