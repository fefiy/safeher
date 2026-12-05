import 'server-only';
import type { UrgencyLevel } from '@/lib/contract';
import { randomCode } from '@/lib/phone';
import { env } from './env';
import { groqJson } from './groq';
import { parseUrgency, ruleBasedUrgency, URGENCY_PROMPT } from './guide';
import { ApiError } from './http';
import { db } from './supabase';

/** A case code (SS-4821) that is not in use yet. Widens to 5–6 digits if 4 are crowded. */
export async function createUniqueCaseCode(): Promise<string> {
  for (let attempt = 0; attempt < 12; attempt++) {
    const digits = attempt < 6 ? 4 : attempt < 10 ? 5 : 6;
    const code = randomCode('SS', digits);
    const { data, error } = await db().from('reports').select('id').eq('case_code', code).maybeSingle();
    if (error) throw new ApiError('server');
    if (!data) return code;
  }
  throw new ApiError('server');
}

/**
 * Urgency label for the dashboard (high / medium / low). Uses the model when
 * GROQ_API_KEY is set, with keyword rules as the fallback. The text is sent only to
 * the model provider, and never logged.
 */
export async function labelUrgency(input: {
  abuseType: string | null;
  description: string;
  occurredAt?: string | null;
}): Promise<UrgencyLevel> {
  const fallback = ruleBasedUrgency(input);
  if (!env('GROQ_API_KEY')) return fallback;
  try {
    const out = await groqJson<{ urgency?: string }>(
      [
        { role: 'system', content: URGENCY_PROMPT },
        {
          role: 'user',
          content: `Type: ${input.abuseType ?? 'unknown'}\nWhen: ${input.occurredAt ?? 'unknown'}\nReport:\n${input.description.slice(0, 4000)}`,
        },
      ],
      { maxTokens: 20 },
    );
    const label = parseUrgency(out.urgency);
    // Rules can only raise the level, never lower what the model says.
    if (!label) return fallback;
    return fallback === 'high' ? 'high' : label;
  } catch {
    return fallback;
  }
}
