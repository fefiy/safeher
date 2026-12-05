'use client';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AnswerLegalQuestionResponse, CaseStatus, ListLegalQuestionsResponse } from '@/lib/contract';
import { MFA_API, staffMfaRequiredClient } from '@/lib/mfa';
import { isStaffRole, type UserRole } from '@/lib/types';
import type { AlertSummary, DashboardSource, EvidenceItem, InboxItem } from './types';

/**
 * Live dashboard data: Supabase in the browser with the staff member's own login.
 * RLS and consent-filtered RPCs decide what they can read (referrals filtered by consent
 * and logged to access_log; case managers/sysadmins also see alerts). Writes and signed
 * file links go through the Next.js API.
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
  return {
    referralId: String(r.referral_id),
    reportId: String(r.report_id),
    caseCode: String(r.case_code),
    abuseType: (r.abuse_type ?? null) as InboxItem['abuseType'],
    urgency: r.urgency as InboxItem['urgency'],
    status: r.status as InboxItem['status'],
    consent: r.consent as InboxItem['consent'],
    description: String(r.description ?? ''),
    occurredAt: (r.occurred_at as string | null) ?? null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    locationLabel: (r.location_label as string | null) ?? null,
    note: (r.note as string | null) ?? null,
    fromSos: Boolean(r.from_sos),
  };
}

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
    const { data: profile } = await sb()
      .from('profiles')
      .select('role, service_type, organizations(name)')
      .eq('id', user.id)
      .maybeSingle();
    if (!profile || !isStaffRole(profile.role as UserRole)) return null;
    if (staffMfaRequiredClient) {
      const { verified } = await api<{ verified: boolean }>(MFA_API);
      if (!verified) throw new Error('mfa');
    }
    const org = (Array.isArray(profile.organizations) ? profile.organizations[0] : profile.organizations) as Row | null;
    const role: 'caseworker' | 'lawyer' =
      profile.role === 'provider' && profile.service_type === 'legal' ? 'lawyer' : 'caseworker';
    return {
      email: user.email ?? '',
      role,
      serviceName: (org?.name as string) ?? null,
    };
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
    const { data, error } = await sb().rpc('list_referrals_for_staff');
    if (error) throw new Error('server');
    return ((data ?? []) as Row[]).map(toItem);
  },

  async item(id) {
    const { data, error } = await sb().rpc('get_referral_for_staff', { p_referral_id: id });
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
