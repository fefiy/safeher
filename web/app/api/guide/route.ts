import type { GuideResponse, Service } from '@/lib/contract';
import { addisChat } from '@/lib/server/addisai';
import { env } from '@/lib/server/env';
import { groqJson } from '@/lib/server/groq';
import {
  FALLBACK_REPLY,
  finalizeGuide,
  guideSystemPrompt,
  ruleBasedGuide,
  signalsDanger,
  trimHistory,
} from '@/lib/server/guide';
import { clientIp, handler, json, readJson } from '@/lib/server/http';
import { toService, type Row } from '@/lib/server/mappers';
import { HOUR, limit } from '@/lib/server/rateLimit';
import { guideBody } from '@/lib/server/schemas';
import { db } from '@/lib/server/supabase';

const ADDIS_ABABA = { lat: 9.0108, lng: 38.7613 };

/**
 * POST /api/guide — AI help guide (SPEC M2). Returns {reply, suggestedServiceIds, showSOS}.
 *
 * Model order:
 *  1. Groq (GROQ_API_KEY) — JSON with the reply and service ids.
 *  2. Addis AI chat (ADDIS_AI_API_KEY, Amharic / Afaan Oromo) — reply text; services by rules.
 *  3. Keyword rules — always works, so the guide never fails her.
 * Danger words always turn on showSOS, whatever the model says. Nothing is stored.
 */
export const POST = handler(async (req: Request) => {
  const body = await readJson(req, guideBody);
  limit([{ key: `guide:ip:${clientIp(req)}`, limit: 120, windowMs: HOUR }]);

  const services = await loadServices(body.location ?? ADDIS_ABABA);
  const history = trimHistory(body.history);
  const system = guideSystemPrompt(body.language, services);

  if (env('GROQ_API_KEY')) {
    try {
      const raw = await groqJson<Partial<GuideResponse>>([
        { role: 'system', content: system },
        ...history,
        { role: 'user', content: body.message },
      ]);
      return json(finalizeGuide(raw, body.message, services, FALLBACK_REPLY[body.language]));
    } catch {
      // fall through
    }
  }

  if (env('ADDIS_AI_API_KEY') && (body.language === 'am' || body.language === 'om')) {
    try {
      const reply = await addisChat({
        prompt: body.message,
        language: body.language,
        system: `${system}\n\nAnswer with plain text only (no JSON).`,
        history,
      });
      const rules = ruleBasedGuide(body.message, body.language, services);
      return json<GuideResponse>({ ...rules, reply: reply || rules.reply, showSOS: signalsDanger(body.message) });
    } catch {
      // fall through
    }
  }

  return json(ruleBasedGuide(body.message, body.language, services));
});

async function loadServices(point: { lat: number; lng: number }): Promise<Service[]> {
  try {
    const { data } = await db().rpc('nearby_services', { lat: point.lat, lng: point.lng, category: null, max_results: 12 });
    return ((data ?? []) as Row[]).map(toService);
  } catch {
    return [];
  }
}
