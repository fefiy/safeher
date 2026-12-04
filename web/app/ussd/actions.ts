'use server';

// Basic-phone channel (M12), shown as a web simulator for the demo. A real launch would
// receive the same menu choices from a USSD gateway. Nothing she types here is free text:
// only menu numbers, so no story, name or phone number is collected.
import { headers } from 'next/headers';
import { z } from 'zod';
import { DUE_HOURS, HOUR, chooseService } from '@/lib/case-plan';
import { hashLinkCode, newLinkCode, normalizeLinkCode } from '@/lib/link-code';
import { rateLimit } from '@/lib/rate-limit';
import { ABUSE_TYPES, WHEN_OPTIONS, needsUrgentHealthCare, occurredAt } from '@/lib/referral';
import { getServices } from '@/lib/services';
import { createAdminClient } from '@/lib/supabase/server';
import type { ServiceType } from '@/lib/types';

async function allowed(kind: string, limit: number): Promise<boolean> {
  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'local';
  return rateLimit(`ussd:${kind}:${ip}`, limit, 10 * 60_000);
}

const helpSchema = z.object({
  abuseType: z.enum(ABUSE_TYPES),
  when: z.enum(WHEN_OPTIONS),
  inDanger: z.boolean(),
});

export type UssdHelpResult =
  | { ok: true; code: string; linkCode: string; urgentHealth: boolean }
  | { ok: false; error: 'invalid' | 'rate_limited' | 'failed' };

/** "1 Get help": a minimal case (type + when) for a case manager. Triage runs in the database. */
export async function ussdGetHelp(input: z.input<typeof helpSchema>): Promise<UssdHelpResult> {
  const parsed = helpSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'invalid' };
  if (!(await allowed('help', 5))) return { ok: false, error: 'rate_limited' };
  const d = parsed.data;
  const when = occurredAt(d.when);
  const linkCode = newLinkCode();
  const urgentHealth = needsUrgentHealthCare({ abuseTypes: [d.abuseType], when: d.when });

  try {
    const db = createAdminClient();
    const { data: report, error } = await db
      .from('reports')
      .insert({
        survivor_id: null,
        source: 'ussd',
        link_code_hash: hashLinkCode(linkCode),
        abuse_type: d.abuseType,
        abuse_types: [d.abuseType],
        description: '',
        occurred_at: when?.toISOString() ?? null,
        occurred_unknown: when === null,
        in_danger: d.inDanger,
        consent: 'want_help',
        urgency: d.inDanger || urgentHealth ? 'high' : 'medium',
      })
      .select('id, case_code, health_deadline')
      .single();
    if (error || !report) return { ok: false, error: 'failed' };

    // Sexual violence within 72 hours: send the health referral now, as triage would.
    if (urgentHealth) {
      const service = chooseService('health', await getServices(), null, true);
      const due = Math.min(
        report.health_deadline ? new Date(report.health_deadline).getTime() : Infinity,
        Date.now() + DUE_HOURS.critical * HOUR,
      );
      await Promise.all([
        db.from('referrals').insert({
          report_id: report.id,
          service_id: service?.id ?? null,
          need: 'health',
          status: 'sent',
          priority: 'critical',
          due_at: new Date(due).toISOString(),
          added_by: 'triage',
        }),
        db.from('consents').insert({ report_id: report.id, need: 'health', fields: ['what_happened', 'when'] }),
      ]);
    }
    await db.from('case_events').insert({
      report_id: report.id,
      actor_kind: 'system',
      type: 'case_created',
      data: { via: 'ussd', needs: urgentHealth ? ['health'] : [] },
    });
    return { ok: true, code: String(report.case_code), linkCode, urgentHealth };
  } catch {
    return { ok: false, error: 'failed' };
  }
}

export type UssdCaseResult =
  | { ok: true; open: boolean; needs: Array<{ need: string; status: string }> }
  | { ok: false; error: 'not_found' | 'rate_limited' | 'failed' };

/** "2 Check my case": case code + the secret code from "Get help". Status only, never the story. */
export async function ussdCheckCase(code: string, linkCode: string): Promise<UssdCaseResult> {
  if (!(await allowed('check', 10))) return { ok: false, error: 'rate_limited' };
  const caseCode = code.trim().toUpperCase();
  if (!/^SS-[A-Z0-9-]{4,12}$/.test(caseCode) || normalizeLinkCode(linkCode).length !== 8) {
    return { ok: false, error: 'not_found' };
  }
  try {
    const db = createAdminClient();
    const { data: report } = await db
      .from('reports')
      .select('id, status, link_code_hash, referrals(need, status)')
      .eq('case_code', caseCode)
      .maybeSingle();
    if (!report || report.link_code_hash !== hashLinkCode(linkCode)) return { ok: false, error: 'not_found' };
    const refs = (report.referrals ?? []) as Array<{ need: string | null; status: string }>;
    return {
      ok: true,
      open: report.status !== 'closed',
      needs: refs.map((r) => ({ need: r.need ?? 'support', status: r.status })),
    };
  } catch {
    return { ok: false, error: 'failed' };
  }
}

const SERVICE_MENU: Record<string, ServiceType[]> = {
  health: ['one_stop', 'health'],
  police: ['police'],
  legal: ['legal'],
  shelter: ['shelter', 'protection'],
};

/** "3 Nearest service": three places by type, 24-hour places first (no location on USSD). */
export async function ussdServices(kind: keyof typeof SERVICE_MENU): Promise<Array<{ name: string; phone: string | null; open24h: boolean }>> {
  const types = SERVICE_MENU[kind];
  if (!types) return [];
  const all = await getServices();
  return all
    .filter((s) => types.includes(s.category))
    .sort((a, b) => Number(b.open24h) - Number(a.open24h))
    .slice(0, 3)
    .map((s) => ({ name: s.name, phone: s.phone, open24h: s.open24h }));
}
