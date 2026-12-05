'use client';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AnswerLegalQuestionResponse, CaseStatus, ListLegalQuestionsResponse } from '@/lib/contract';
import { MFA_API, staffMfaRequiredClient } from '@/lib/mfa';
import type { AlertSummary, DashboardSource, EvidenceItem, InboxItem } from './types';

/**
 * Live dashboard data: Supabase in the browser with the staff member's own login.
 * RLS decides what they can read (their service's referrals and reports; caseworkers
 * also see alerts). Writes and signed file links go through the Next.js API.
 */
let client: SupabaseClient | null = null;
export function sb(): SupabaseClient {
  if (!client) {
    client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: true, storageKey: 'safeher-staff' },
    });
  }
  return client;
}

type Row = Record<string, unknown>;

function toItem(r: Row): InboxItem {
  const rep = (Array.isArray(r.reports) ? r.reports[0] : r.reports) as Row;
  return {
    referralId: String(r.id),
    reportId: String(rep.id),
    caseCode: String(rep.case_code),
    abuseType: (rep.abuse_type ?? null) as InboxItem['abuseType'],
    urgency: rep.urgency as InboxItem['urgency'],
    status: r.status as InboxItem['status'],
    consent: rep.consent as InboxItem['consent'],
    description: String(rep.description ?? ''),
    occurredAt: (rep.occurred_at as string | null) ?? null,
    createdAt: String(rep.created_at),
    updatedAt: String(r.updated_at),
    locationLabel: (rep.location_label as string | null) ?? null,
    note: (r.note as string | null) ?? null,
    fromSos: Boolean(rep.source_alert_id),
  };
}

const ITEM_SELECT =
  'id, status, note, updated_at, reports(id, case_code, abuse_type, urgency, consent, description, occurred_at, created_at, location_label, source_alert_id)';

async function token(): Promise<string> {
  const { data } = await sb().auth.getSession();
  const t = data.session?.access_token;
  if (!t) throw new Error('unauthorized');
  return t;
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { ...(init.headers ?? {}), Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'server');
  return (await res.json()) as T;
}

export const liveSource: DashboardSource = {
  mode: 'live',

  async me() {
    const { data } = await sb().auth.getSession();
    const user = data.session?.user;
    if (!user) return null;
    const { data: staff } = await sb()
      .from('staff')
      .select('email, role, services(name)')
      .eq('id', user.id)
      .maybeSingle();
    if (!staff) return null;
    if (staffMfaRequiredClient) {
      const { verified } = await api<{ verified: boolean }>(MFA_API);
      if (!verified) throw new Error('mfa');
    }
    const svc = (Array.isArray(staff.services) ? staff.services[0] : staff.services) as Row | null;
    return { email: String(staff.email), role: staff.role, serviceName: (svc?.name as string) ?? null };
  },

  async signIn(email, password) {
    const { error } = await sb().auth.signInWithPassword({ email, password });
    if (error) throw new Error('invalid');
    if (!(await liveSource.me())) {
      await sb().auth.signOut();
      throw new Error('not_staff');
    }
  },

  async signOut() {
    await fetch(MFA_API, { method: 'DELETE' }).catch(() => undefined);
    await sb().auth.signOut();
  },

  async inbox() {
    const { data, error } = await sb().from('referrals').select(ITEM_SELECT).order('updated_at', { ascending: false });
    if (error) throw new Error('server');
    return ((data ?? []) as Row[]).map(toItem);
  },

  async item(id) {
    const { data, error } = await sb().from('referrals').select(ITEM_SELECT).eq('id', id).maybeSingle();
    if (error) throw new Error('server');
    return data ? toItem(data as Row) : null;
  },

  async updateStatus(id, status: CaseStatus, note) {
    await api(`/api/referrals/${id}`, { method: 'PATCH', body: JSON.stringify({ status, note }) });
    const item = await liveSource.item(id);
    if (!item) throw new Error('not_found');
    return item;
  },

  async evidence(referralId) {
    const res = await api<{ items: EvidenceItem[] }>(`/api/dashboard/referrals/${referralId}/evidence`);
    return res.items;
  },

  async alerts() {
    const since = new Date(Date.now() - 12 * 3600_000).toISOString();
    const { data: alerts, error } = await sb()
      .from('alerts')
      .select('id, trigger, status, started_at, ended_at')
      .or(`status.eq.active,started_at.gte.${since}`)
      .order('started_at', { ascending: false })
      .limit(50);
    if (error) throw new Error('server');
    const ids = (alerts ?? []).map((a) => a.id);
    const { data: points } = ids.length
      ? await sb()
          .from('alert_locations')
          .select('alert_id, lat, lng, recorded_at')
          .in('alert_id', ids)
          .order('recorded_at', { ascending: true })
          .limit(5000)
      : { data: [] as Row[] };
    return (alerts ?? []).map(
      (a): AlertSummary => ({
        id: a.id,
        trigger: a.trigger,
        status: a.status,
        startedAt: a.started_at,
        endedAt: a.ended_at,
        trail: ((points ?? []) as Row[])
          .filter((p) => p.alert_id === a.id)
          .map((p) => ({ lat: Number(p.lat), lng: Number(p.lng), at: String(p.recorded_at) })),
      }),
    );
  },

  async alertAudio(alertId) {
    const res = await api<{ items: EvidenceItem[] }>(`/api/dashboard/alerts/${alertId}/audio`);
    return res.items;
  },

  watchAlerts(onChange) {
    const channel = sb()
      .channel('safeher-alerts')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'alerts' }, onChange)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'alert_locations' }, onChange)
      .subscribe();
    // Realtime can drop on weak networks: refresh every 30 s as well.
    const poll = setInterval(onChange, 30_000);
    return () => {
      clearInterval(poll);
      sb().removeChannel(channel);
    };
  },

  async questions() {
    const res = await api<ListLegalQuestionsResponse>('/api/rights/questions');
    return res.questions;
  },

  async answerQuestion(id, lawyerAnswer, status) {
    const res = await api<AnswerLegalQuestionResponse>(`/api/rights/questions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ lawyerAnswer, status }),
    });
    return res.question;
  },
};
